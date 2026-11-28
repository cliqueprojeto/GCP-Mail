#include "transport.h"
#include "mailformat.h"

#include <QDateTime>
#include <QDeadlineTimer>
#include <QRegularExpression>
#include <QSslSocket>
#include <QStringConverter>
#include <QTextDocument>
#include <QUuid>
#include <algorithm>
#include <stdexcept>

namespace {
constexpr int timeout = 8000;
constexpr qsizetype maxMessage = 2 * 1024 * 1024;
constexpr int batchSize = 30;

class Protocol {
public:
    Protocol(const QString &host, quint16 port, bool startTls = false)
    {
        socket.setReadBufferSize(maxMessage);
        socket.setPeerVerifyMode(QSslSocket::VerifyPeer);
        socket.setPeerVerifyName(host);
        if (startTls) {
            socket.connectToHost(host, port);
            require(socket.waitForConnected(timeout), "connection");
        } else {
            socket.connectToHostEncrypted(host, port);
            require(socket.waitForEncrypted(timeout), "tls");
        }
    }

    void encrypt()
    {
        socket.startClientEncryption();
        require(socket.waitForEncrypted(timeout), "tls");
    }

    void write(const QByteArray &bytes)
    {
        require(socket.write(bytes) == bytes.size(), "connection");
        QDeadlineTimer deadline(timeout);
        while (socket.bytesToWrite() > 0)
            require(deadline.remainingTime() > 0 &&
                    socket.waitForBytesWritten(int(deadline.remainingTime())), "connection");
    }

    QByteArray line()
    {
        QDeadlineTimer deadline(timeout);
        while (!socket.canReadLine()) {
            require(socket.bytesAvailable() < 65536, "limit");
            wait(deadline);
        }
        auto data = socket.readLine(65537);
        require(data.endsWith("\r\n") && data.size() <= 65536, "protocol");
        data.chop(2);
        return data;
    }

    QByteArray literal(qsizetype count)
    {
        require(count >= 0 && count <= maxMessage, "limit");
        QByteArray data;
        QDeadlineTimer deadline(timeout);
        while (data.size() < count) {
            if (!socket.bytesAvailable())
                wait(deadline);
            data += socket.read(count - data.size());
        }
        return data;
    }

    QByteArray imap(const QByteArray &command, QByteArray *lastLiteral = nullptr)
    {
        const QByteArray tag = "G" + QByteArray::number(++sequence);
        write(tag + ' ' + command + "\r\n");
        QByteArray result;
        for (int i = 0; i < 2048; ++i) {
            const auto response = line();
            if (response.startsWith(tag + ' ')) {
                require(response.mid(tag.size() + 1).toUpper().startsWith("OK"), "rejected");
                return result;
            }
            if (response.endsWith('}')) {
                const auto start = response.lastIndexOf('{');
                bool ok = false;
                const auto size = response.mid(start + 1, response.size() - start - 2).toLongLong(&ok);
                if (start >= 0 && ok) {
                    auto payload = literal(size);
                    if (lastLiteral)
                        *lastLiteral = std::move(payload);
                }
            }
            require(result.size() + response.size() < 1024 * 1024, "limit");
            result += response + '\n';
        }
        throw std::runtime_error("limit");
    }

    QByteArray pop(const QByteArray &command = {})
    {
        if (!command.isEmpty())
            write(command + "\r\n");
        auto answer = line();
        require(answer.startsWith("+OK"), "rejected");
        return answer;
    }

    QByteArray popData(qsizetype limit)
    {
        QByteArray result;
        while (true) {
            auto item = line();
            if (item == ".")
                return result;
            if (item.startsWith(".."))
                item.remove(0, 1);
            require(result.size() + item.size() + 2 <= limit, "limit");
            result += item + "\r\n";
        }
    }

    void smtp(const QByteArray &command, int expected, int also = 0)
    {
        if (!command.isEmpty())
            write(command + "\r\n");
        for (int i = 0; i < 100; ++i) {
            const auto response = line();
            const auto code = response.left(3).toInt();
            require(code == expected || (also != 0 && code == also), "rejected");
            if (response.size() == 3 || response.at(3) == ' ')
                return;
            require(response.at(3) == '-', "protocol");
        }
        throw std::runtime_error("limit");
    }

private:
    QSslSocket socket;
    int sequence = 0;
    QDeadlineTimer sessionDeadline{35000};

    static void require(bool valid, const char *error)
    {
        if (!valid)
            throw std::runtime_error(error);
    }

    void wait(QDeadlineTimer &deadline)
    {
        const auto remaining = qMin(deadline.remainingTime(), sessionDeadline.remainingTime());
        require(remaining > 0 && socket.waitForReadyRead(int(remaining)), "connection");
    }
};

QByteArray quoted(QByteArray value)
{
    return '"' + value.replace("\\", "\\\\").replace("\"", "\\\"") + '"';
}

QByteArray quotedPrintable(QByteArray data, bool header = false)
{
    if (header)
        data.replace('_', ' ');
    QByteArray result;
    for (qsizetype i = 0; i < data.size(); ++i) {
        if (data[i] == '=' && i + 2 < data.size()) {
            const auto next = data.mid(i + 1, 2);
            if (next == "\r\n") {
                i += 2;
                continue;
            }
            bool ok = false;
            const auto byte = next.toUInt(&ok, 16);
            if (ok) {
                result += char(byte);
                i += 2;
                continue;
            }
        }
        result += data[i];
    }
    return result;
}

QString decodeText(const QByteArray &bytes, const QByteArray &charset)
{
    QStringDecoder decoder(charset.isEmpty() ? "UTF-8" : charset.constData());
    return decoder.isValid() ? QString(decoder(bytes)) : QString::fromUtf8(bytes);
}

QString decodeHeader(const QByteArray &bytes)
{
    static const QRegularExpression encoded(R"(=\?([^?]+)\?([bBqQ])\?([^?]*)\?=)");
    const QString header = QString::fromUtf8(bytes);
    auto matches = encoded.globalMatch(header);
    QString result;
    qsizetype position = 0;
    bool first = true;
    while (matches.hasNext()) {
        const auto match = matches.next();
        const auto gap = header.mid(position, match.capturedStart() - position);
        if (first || !gap.trimmed().isEmpty())
            result += gap;
        first = false;
        auto payload = match.captured(3).toLatin1();
        payload = match.captured(2).compare("B", Qt::CaseInsensitive) == 0
                  ? QByteArray::fromBase64(payload) : quotedPrintable(payload, true);
        result += decodeText(payload, match.captured(1).toLatin1());
        position = match.capturedEnd();
    }
    return result + header.mid(position);
}

QByteArray parameter(const QByteArray &header, const QString &name)
{
    const QRegularExpression expression("(?:^|;)\\s*" + name +
        R"rx(\s*=\s*(?:"([^"]*)"|([^;\s]+)))rx", QRegularExpression::CaseInsensitiveOption);
    const auto match = expression.match(QString::fromLatin1(header));
    return (match.captured(1).isEmpty() ? match.captured(2) : match.captured(1)).toLatin1();
}

struct MimePart {
    QHash<QByteArray, QByteArray> headers;
    QByteArray body;
};

MimePart splitMessage(const QByteArray &raw)
{
    MimePart message;
    const auto separator = raw.indexOf("\r\n\r\n");
    if (separator < 0)
        return message;
    const auto headers = raw.left(separator).split('\n');
    QByteArray key;
    for (auto line : headers) {
        if ((line.startsWith(' ') || line.startsWith('\t')) && !key.isEmpty()) {
            message.headers[key] += ' ' + line.trimmed();
            continue;
        }
        const auto colon = line.indexOf(':');
        key = colon > 0 ? line.left(colon).toLower() : QByteArray();
        if (!key.isEmpty())
            message.headers.insert(key, line.mid(colon + 1).trimmed());
    }
    message.body = raw.mid(separator + 4);
    return message;
}

class OfflineDocument : public QTextDocument {
    QVariant loadResource(int, const QUrl &) override { return {}; }
};

QString plainBody(const MimePart &part, bool wantHtml, int depth = 0)
{
    const auto disposition = part.headers.value("content-disposition").toLower();
    if (depth > 8 || disposition.startsWith("attachment"))
        return {};
    const auto type = part.headers.value("content-type");
    if (type.toLower().startsWith("multipart/")) {
        const auto boundary = parameter(type, "boundary");
        if (boundary.isEmpty())
            return {};
        const auto marker = "\r\n--" + boundary;
        const auto body = "\r\n" + part.body;
        auto position = body.indexOf(marker + "\r\n");
        while (position >= 0) {
            const auto start = position + marker.size() + 2;
            const auto end = body.indexOf(marker, start);
            if (end < 0)
                break;
            const auto text = plainBody(splitMessage(body.mid(start, end - start)), wantHtml, depth + 1);
            if (!text.isEmpty())
                return text;
            if (body.mid(end + marker.size(), 2) == "--")
                break;
            position = end;
        }
        return {};
    }
    const bool html = type.toLower().startsWith("text/html");
    if (html != wantHtml || (!html && !type.isEmpty() && !type.toLower().startsWith("text/plain")))
        return {};
    const auto encoding = part.headers.value("content-transfer-encoding").toLower();
    auto body = part.body;
    if (encoding == "base64")
        body = QByteArray::fromBase64(body);
    if (encoding == "quoted-printable")
        body = quotedPrintable(body);
    const auto decoded = decodeText(body, parameter(type, "charset"));
    if (html)
        return decoded;
    return QString(decoded).replace("\r\n", "\n").trimmed();
}

QVariantList imapMessages(Protocol &server, const Account &account)
{
    if (!server.line().startsWith("* OK"))
        throw std::runtime_error("protocol");
    server.imap("LOGIN " + quoted(account.address.toUtf8()) + ' ' + quoted(account.secret.toUtf8()));
    const auto mailbox = server.imap("EXAMINE INBOX");
    static const QRegularExpression validity(R"(\[UIDVALIDITY (\d+)\])",
                                              QRegularExpression::CaseInsensitiveOption);
    const auto epoch = validity.match(QString::fromLatin1(mailbox)).captured(1);
    if (epoch.isEmpty())
        throw std::runtime_error("protocol");

    int count = 0;
    for (const auto &line : mailbox.split('\n')) {
        if (line.endsWith(" EXISTS") && line.startsWith("* "))
            count = line.split(' ').value(1).toInt();
    }

    QVariantList messages;
    if (count <= 0)
        return messages;
    const auto range = QByteArray::number(qMax(1, count - batchSize + 1)) + ':' + QByteArray::number(count);
    const auto overview = server.imap("FETCH " + range + " (UID RFC822.SIZE FLAGS)");
    static const QRegularExpression uidPattern(R"(\bUID (\d+)\b)", QRegularExpression::CaseInsensitiveOption);
    static const QRegularExpression sizePattern(R"(\bRFC822\.SIZE (\d+)\b)", QRegularExpression::CaseInsensitiveOption);
    auto lines = overview.split('\n');
    std::reverse(lines.begin(), lines.end());
    for (const auto &line : lines) {
        const auto parsed = QString::fromLatin1(line);
        const auto uid = uidPattern.match(parsed).captured(1);
        const auto size = sizePattern.match(parsed).captured(1).toLongLong();
        if (uid.isEmpty() || size <= 0)
            continue;
        QByteArray raw;
        const bool oversized = size > maxMessage;
        server.imap("UID FETCH " + uid.toLatin1() +
                    (oversized ? " (BODY.PEEK[HEADER])" : " (BODY.PEEK[])"), &raw);
        if (raw.isEmpty())
            continue;
        auto message = decodeMessage(raw, epoch + ':' + uid);
        message.insert("unread", !line.contains("\\Seen"));
        message.insert("oversized", oversized);
        messages.append(message);
    }
    return messages;
}

QVariantList popMessages(Protocol &server, const Account &account)
{
    server.pop();
    server.pop("USER " + account.address.toUtf8());
    server.pop("PASS " + account.secret.toUtf8());
    const int count = server.pop("STAT").simplified().split(' ').value(1).toInt();
    QVariantList messages;
    for (int number = count; number > qMax(0, count - batchSize); --number) {
        const auto position = QByteArray::number(number);
        const auto id = server.pop("UIDL " + position).simplified().split(' ').value(2);
        if (id.isEmpty())
            throw std::runtime_error("protocol");
        const auto size = server.pop("LIST " + position).simplified().split(' ').value(2).toLongLong();
        const bool oversized = size > maxMessage;
        server.pop(oversized ? "TOP " + position + " 0" : "RETR " + position);
        auto message = decodeMessage(server.popData(maxMessage), QString::fromLatin1(id));
        message.insert("oversized", oversized);
        messages.append(message);
    }
    return messages;
}
}

bool validAddress(const QString &address)
{
    static const QRegularExpression pattern(R"(^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$)");
    return address.size() <= 254 && pattern.match(address).hasMatch();
}

static QString messageId(const QByteArray &header)
{
    static const QRegularExpression pattern(R"rx(<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~@-]{1,240})>)rx");
    return pattern.match(QString::fromLatin1(header)).captured(0);
}

QVariantMap decodeMessage(const QByteArray &raw, const QString &id)
{
    const auto part = splitMessage(raw);
    const auto ownId = messageId(part.headers.value("message-id"));
    auto threadId = messageId(part.headers.value("references"));
    if (threadId.isEmpty())
        threadId = messageId(part.headers.value("in-reply-to"));
    if (threadId.isEmpty())
        threadId = ownId;
    const auto from = decodeHeader(part.headers.value("from")).trimmed();
    const auto angle = from.lastIndexOf('<');
    QString name = angle > 0 ? from.left(angle).trimmed() : from;
    if (name.startsWith('"') && name.endsWith('"'))
        name = name.mid(1, name.size() - 2);
    auto date = QDateTime::fromString(QString::fromLatin1(part.headers.value("date")), Qt::RFC2822Date);
    auto body = plainBody(part, false);
    const auto rawHtml = plainBody(part, true);
    const auto readableHtml = rawHtml.isEmpty() ? QString() : safeMailHtml(rawHtml);
    if (body.isEmpty() && !readableHtml.isEmpty()) {
        OfflineDocument document;
        document.setHtml(readableHtml);
        body = document.toPlainText().trimmed();
    }
    return {{"id", id}, {"messageId", ownId}, {"conversation", threadId}, {"from", name}, {"address", angle >= 0 && from.endsWith('>') ?
             from.mid(angle + 1, from.size() - angle - 2) : from},
            {"subject", decodeHeader(part.headers.value("subject"))}, {"body", body}, {"html", readableHtml},
            {"preview", body.simplified().left(160)}, {"date", date.toLocalTime()},
            {"folder", "inbox"}, {"category", "primary"}, {"unread", true}};
}

MailResult receiveMail(const Account &account)
{
    try {
        Protocol server(account.incoming, account.incomingPort);
        return {account.pop ? popMessages(server, account) : imapMessages(server, account), {}};
    } catch (const std::exception &error) {
        return {{}, QString::fromLatin1(error.what())};
    }
}

QString sendMail(const Account &account, const QString &recipient,
                 const QString &subject, const QString &body, const QString &replyTo)
{
    if (!validAddress(account.address) || !validAddress(recipient))
        return "address";
    bool transmitting = false;
    try {
        Protocol server(account.outgoing, account.outgoingPort, account.startTls);
        server.smtp({}, 220);
        server.smtp("EHLO localhost", 250);
        if (account.startTls) {
            server.smtp("STARTTLS", 220);
            server.encrypt();
            server.smtp("EHLO localhost", 250);
        }
        const auto address = account.address.toUtf8();
        const auto to = recipient.toUtf8();
        const auto auth = (QByteArray(1, '\0') + address + '\0' + account.secret.toUtf8()).toBase64();
        server.smtp("AUTH PLAIN " + auth, 235);
        server.smtp("MAIL FROM:<" + address + '>', 250);
        server.smtp("RCPT TO:<" + to + '>', 250, 251);
        server.smtp("DATA", 354);
        QByteArray message = "From: " + address + "\r\nTo: " + to +
            "\r\nDate: " + QDateTime::currentDateTime().toString(Qt::RFC2822Date).toLatin1() +
            "\r\nMessage-ID: <" + QUuid::createUuid().toString(QUuid::WithoutBraces).toLatin1() +
            '@' + address.split('@').constLast() + ">\r\n";
        const auto replyId = messageId(replyTo.toLatin1());
        if (!replyId.isEmpty())
            message += "In-Reply-To: " + replyId.toLatin1() + "\r\nReferences: " + replyId.toLatin1() + "\r\n";
        message += "Subject:";
        QByteArray subjectChunk;
        for (const auto point : subject.toUcs4()) {
            const auto code = char32_t(point);
            const auto next = QString::fromUcs4(&code, 1).toUtf8();
            if (subjectChunk.size() + next.size() > 42) {
                message += " =?UTF-8?B?" + subjectChunk.toBase64() + "?=\r\n";
                subjectChunk.clear();
            }
            subjectChunk += next;
        }
        if (!subjectChunk.isEmpty())
            message += " =?UTF-8?B?" + subjectChunk.toBase64() + "?=";
        const QByteArray boundary = "gcp-" + QUuid::createUuid().toString(QUuid::WithoutBraces).toLatin1();
        message += "\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=\"" +
                   boundary + "\"\r\n\r\n";
        const auto rendered = formatMail(body);
        const auto addPart = [&](const QByteArray &format, const QString &source) {
            message += "--" + boundary + "\r\nContent-Type: text/" + format + "; charset=UTF-8\r\n"
                       "Content-Transfer-Encoding: base64\r\n\r\n";
            const auto encoded = QString(source).replace("\r\n", "\n").replace("\n", "\r\n").toUtf8().toBase64();
            for (qsizetype i = 0; i < encoded.size(); i += 76)
                message += encoded.mid(i, 76) + "\r\n";
        };
        addPart("plain", rendered.plain);
        addPart("html", "<!doctype html><html><body><div style=\"max-width:660px;width:100%;"
            "font-family:Inter,Arial,sans-serif;line-height:1.55;overflow-wrap:anywhere;\">" +
            rendered.html + "</div></body></html>");
        message += "--" + boundary + "--\r\n";
        transmitting = true;
        server.smtp(message + '.', 250);
        return {};
    } catch (const std::exception &error) {
        return transmitting && QByteArray(error.what()) == "connection" ?
               QStringLiteral("uncertain") : QString::fromLatin1(error.what());
    }
}
