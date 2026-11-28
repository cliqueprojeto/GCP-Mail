#include "mailformat.h"

#include <QRegularExpression>
#include <QTextBlock>
#include <QTextDocument>
#include <QTextFragment>
#include <QTextList>
#include <QUrl>

namespace {
QString safeLink(const QString &address)
{
    const QUrl url(address.trimmed(), QUrl::StrictMode);
    if (!url.isValid())
        return {};
    if ((url.scheme() == "https" || url.scheme() == "http") &&
        !url.host().isEmpty() && url.userInfo().isEmpty())
        return url.toString(QUrl::FullyEncoded).toHtmlEscaped();
    if (url.scheme() == "mailto" && !url.path().isEmpty() && url.query().isEmpty())
        return url.toString(QUrl::FullyEncoded).toHtmlEscaped();
    return {};
}

FormattedMail inlineContent(const QString &line)
{
    static const QRegularExpression markup(R"rx(\[([^\[\]]+)\]\(([^()\s]+)\)|(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(`([^`]+)`))rx");
    FormattedMail result;
    qsizetype end = 0;
    auto terms = markup.globalMatch(line);
    while (terms.hasNext()) {
        const auto term = terms.next();
        const auto skipped = line.mid(end, term.capturedStart() - end);
        result.plain += skipped;
        result.html += skipped.toHtmlEscaped();
        end = term.capturedEnd();
        if (!term.captured(1).isEmpty()) {
            const auto label = term.captured(1);
            const auto link = safeLink(term.captured(2));
            result.plain += label + (link.isEmpty() ? QString() : " (" + term.captured(2) + ')');
            result.html += link.isEmpty() ? label.toHtmlEscaped() :
                           "<a style=\"color:#5132cb;\" href=\"" + link + "\">" + label.toHtmlEscaped() + "</a>";
            continue;
        }
        const auto text = term.captured(term.captured(3).isEmpty() ? term.captured(5).isEmpty() ? 8 : 6 : 4);
        const QString tag = !term.captured(3).isEmpty() ? "strong" :
                            !term.captured(5).isEmpty() ? "em" : "code";
        result.plain += text;
        result.html += '<' + tag + '>' + text.toHtmlEscaped() + "</" + tag + '>';
    }
    const auto tail = line.mid(end);
    result.plain += tail;
    result.html += tail.toHtmlEscaped();
    return result;
}

class OfflineDocument : public QTextDocument {
    QVariant loadResource(int, const QUrl &) override { return {}; }
};

void closeList(QString &html, QString &list)
{
    if (list.isEmpty())
        return;
    html += "</" + list + '>';
    list.clear();
}
}

FormattedMail formatMail(const QString &source)
{
    const auto lines = QString(source).replace("\r\n", "\n").split('\n');
    static const QRegularExpression heading(R"(^\s*(#{1,3})\s+(.+)$)");
    static const QRegularExpression bullet(R"(^\s*([-*]|[0-9]+\.)\s+(.+)$)");
    static const QRegularExpression checklist(R"(^\[([xX ])\]\s*(.*)$)");
    FormattedMail output;
    QString list;
    bool code = false;
    for (const auto &line : lines) {
        const auto trimmed = line.trimmed();
        if (trimmed == "```") {
            closeList(output.html, list);
            output.html += code ? "</pre>" : "<pre style=\"white-space:pre-wrap;overflow-wrap:anywhere;\">";
            code = !code;
            continue;
        }
        if (code) {
            output.plain += line + '\n';
            output.html += line.toHtmlEscaped() + '\n';
            continue;
        }
        const auto item = bullet.match(line);
        if (item.hasMatch()) {
            const QString kind = item.captured(1).endsWith('.') ? "ol" : "ul";
            if (list != kind) {
                closeList(output.html, list);
                output.html += '<' + kind + '>';
                list = kind;
            }
            const auto check = checklist.match(item.captured(2));
            const auto prefix = check.hasMatch() ? (check.captured(1) == " " ? QString("☐ ") : QString("☑ ")) : QString();
            const auto text = inlineContent(check.hasMatch() ? check.captured(2) : item.captured(2));
            output.plain += item.captured(1) + ' ' + prefix + text.plain + '\n';
            output.html += "<li>" + prefix + text.html + "</li>";
            continue;
        }
        closeList(output.html, list);
        const auto title = heading.match(line);
        if (title.hasMatch()) {
            const auto text = inlineContent(title.captured(2));
            const auto tag = "h" + QString::number(title.capturedLength(1) + 1);
            output.html += '<' + tag + '>' + text.html + "</" + tag + '>';
            output.plain += text.plain + '\n';
        } else if (trimmed == "---") {
            output.html += "<hr style=\"border:0;border-top:1px solid #c9bfdc;\">";
            output.plain += "———\n";
        } else if (line.startsWith("> ")) {
            const auto text = inlineContent(line.mid(2));
            output.html += "<blockquote style=\"margin:10px 0;padding:2px 12px;border-left:3px solid #bda9ed;\">" +
                           text.html + "</blockquote>";
            output.plain += "> " + text.plain + '\n';
        } else if (trimmed.isEmpty()) {
            output.html += "<br>";
            output.plain += '\n';
        } else {
            const auto text = inlineContent(line);
            output.html += text.html + "<br>";
            output.plain += text.plain + '\n';
        }
    }
    closeList(output.html, list);
    if (code)
        output.html += "</pre>";
    if (output.plain.endsWith('\n'))
        output.plain.chop(1);
    return output;
}

QString safeMailHtml(const QString &source)
{
    OfflineDocument document;
    document.setHtml(source);
    QString result;
    QTextList *activeList = nullptr;
    QString listTag;
    for (auto block = document.begin(); block.isValid(); block = block.next()) {
        if (block.textList() != activeList) {
            closeList(result, listTag);
            activeList = block.textList();
            if (activeList) {
                const auto style = activeList->format().style();
                listTag = style == QTextListFormat::ListDisc || style == QTextListFormat::ListCircle ||
                          style == QTextListFormat::ListSquare ? "ul" : "ol";
                result += '<' + listTag + '>';
            }
        }
        const auto level = block.blockFormat().headingLevel();
        const QString tag = activeList ? "li" : level > 0 ? "h" + QString::number(qBound(2, level, 5)) :
                            block.blockFormat().indent() > 0 ? "blockquote" : "p";
        QString line;
        for (auto fragment = block.begin(); !fragment.atEnd(); ++fragment) {
            const auto span = fragment.fragment();
            const auto format = span.charFormat();
            if (format.isImageFormat())
                continue;
            auto text = span.text().toHtmlEscaped().replace(QChar::LineSeparator, "<br>");
            if (format.fontWeight() >= QFont::DemiBold)
                text = "<strong>" + text + "</strong>";
            if (format.fontItalic())
                text = "<em>" + text + "</em>";
            if (format.fontFixedPitch())
                text = "<code>" + text + "</code>";
            const auto link = safeLink(format.anchorHref());
            if (!link.isEmpty())
                text = "<a href=\"" + link + "\">" + text + "</a>";
            line += text;
        }
        if (!line.isEmpty())
            result += '<' + tag + '>' + line + "</" + tag + '>';
    }
    closeList(result, listTag);
    return result;
}
