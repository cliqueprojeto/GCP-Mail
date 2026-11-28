#include "mailbox.h"
#include "mailformat.h"

#include <QCryptographicHash>
#include <QDateTime>
#include <QDesktopServices>
#include <QDir>
#include <QFile>
#include <QFutureWatcher>
#include <QJsonDocument>
#include <QLocale>
#include <QRegularExpression>
#include <QStandardPaths>
#include <QTimer>
#include <QUrl>
#include <QUuid>
#include <QtConcurrentRun>
#include <algorithm>
#include <memory>

Mailbox::Mailbox(QObject *parent) : QObject(parent)
{
    QFile fixture(":/demo.json");
    if (fixture.open(QIODevice::ReadOnly))
        samples = QJsonDocument::fromJson(fixture.readAll()).toVariant().toList();
    connect(&watcher, &QFileSystemWatcher::fileChanged, this, &Mailbox::checkTheme);
    connect(&watcher, &QFileSystemWatcher::directoryChanged, this, &Mailbox::checkTheme);
    checkTheme();
    auto *ticker = new QTimer(this);
    connect(ticker, &QTimer::timeout, this, &Mailbox::changed);
    ticker->start(30000);
    const auto dataPath = QStandardPaths::writableLocation(QStandardPaths::AppLocalDataLocation);
    if (QDir().mkpath(dataPath)) {
        queueLock = std::make_unique<QLockFile>(dataPath + "/schedule.lock");
        queueLock->setStaleLockTime(0);
        if (queueLock->tryLock(0)) {
            recoverSchedule();
            auto *scheduler = new QTimer(this);
            connect(scheduler, &QTimer::timeout, this, &Mailbox::processSchedule);
            scheduler->start(3000);
        }
    }
}

QString Mailbox::scope(const Account &account)
{
    const auto key = account.address.toUtf8() + '\0' + account.incoming.toUtf8() +
                     '\0' + QByteArray::number(account.incomingPort) + (account.pop ? "pop" : "imap");
    return QString::fromLatin1(QCryptographicHash::hash(key, QCryptographicHash::Sha256).toHex());
}

QString Mailbox::draftScope(const QString &key) const
{
    if (demo())
        return "demo";
    return connections.contains(key) ? key : visibleAccounts().value(0, connections.firstKey());
}

QString Mailbox::address() const
{
    return connections.contains(selectedView) ? connections.value(selectedView).account.address : QString();
}

QVariantList Mailbox::accounts() const
{
    QVariantList result;
    for (auto item = connections.cbegin(); item != connections.cend(); ++item) {
        const auto &connection = item.value();
        result.append(QVariantMap{{"key", item.key()}, {"provider", connection.provider},
            {"address", connection.account.address},
            {"name", connection.name.isEmpty() ? connection.account.address : connection.name}});
    }
    return result;
}

QVariantList Mailbox::workspaces() const
{
    return settings.value("workspaces/list").toList();
}

void Mailbox::setView(const QString &value)
{
    if (selectedView == value)
        return;
    selectedView = value;
    emit changed();
    emit assistantChanged();
}

void Mailbox::saveWorkspace(const QString &key, const QString &name, const QStringList &accounts)
{
    const auto cleanName = name.trimmed().left(65);
    if (cleanName.isEmpty() || accounts.isEmpty()) {
        emit notice("workspaceInvalid");
        return;
    }
    auto entries = workspaces();
    auto selected = key;
    int position = -1;
    for (int i = 0; i < entries.size(); ++i) {
        if (entries.at(i).toMap().value("key").toString() == key) {
            position = i;
            break;
        }
    }
    if (position == -1) {
        selected = "space:" + QUuid::createUuid().toString(QUuid::WithoutBraces);
        position = entries.size();
        entries.append(QVariant());
    }
    auto unique = accounts;
    unique.removeDuplicates();
    entries[position] = QVariantMap{{"key", selected}, {"name", cleanName}, {"accounts", unique}};
    settings.setValue("workspaces/list", entries);
    selectedView = selected;
    emit changed();
    emit assistantChanged();
    emit notice("workspaceSaved");
}

void Mailbox::deleteWorkspace(const QString &key)
{
    auto entries = workspaces();
    for (int i = 0; i < entries.size(); ++i) {
        if (entries.at(i).toMap().value("key").toString() != key)
            continue;
        entries.removeAt(i);
        settings.setValue("workspaces/list", entries);
        if (selectedView == key)
            selectedView = "all";
        emit changed();
        return;
    }
}

QStringList Mailbox::visibleAccounts() const
{
    if (demo())
        return selectedView == "all" ? QStringList{"demo"} : QStringList{};
    if (selectedView == "all")
        return connections.keys();
    if (connections.contains(selectedView))
        return {selectedView};
    QStringList keys;
    if (selectedView.startsWith("provider:")) {
        const auto provider = selectedView.mid(9);
        for (auto item = connections.cbegin(); item != connections.cend(); ++item) {
            if (item.value().provider == provider)
                keys.append(item.key());
        }
        return keys;
    }
    for (const auto &entry : workspaces()) {
        const auto workspace = entry.toMap();
        if (workspace.value("key").toString() == selectedView) {
            for (const auto &key : workspace.value("accounts").toStringList()) {
                if (connections.contains(key))
                    keys.append(key);
            }
            break;
        }
    }
    return keys;
}

QVariantList Mailbox::messages() const
{
    QVariantList result;
    const auto now = QDateTime::currentMSecsSinceEpoch();
    for (const auto &key : visibleAccounts()) {
        const auto state = settings.value("messages/" + key).toMap();
        const auto connection = connections.value(key);
        const auto items = key == "demo" ? settings.value("demo/sent").toList() + samples :
                           connection.sent + connection.received;
        for (const auto &item : items) {
            auto message = item.toMap();
            const auto rawId = message.value("id").toString();
            const auto fields = state.value(rawId).toMap();
            for (auto field = fields.cbegin(); field != fields.cend(); ++field)
                message.insert(field.key(), field.value());
            message.insert("accountKey", key);
            message.insert("accountName", connection.name.isEmpty() ? connection.account.address : connection.name);
            message.insert("provider", connection.provider);
            if (key != "demo")
                message.insert("id", key + '/' + rawId);
            message.insert("snoozed", message.value("wake").toLongLong() > now);
            if (!message.contains("preview"))
                message.insert("preview", message.value("body").toString().simplified().left(148));
            result.append(message);
        }
    }
    if (!demo()) {
        std::stable_sort(result.begin(), result.end(), [](const QVariant &first, const QVariant &second) {
            return first.toMap().value("date").toDateTime() > second.toMap().value("date").toDateTime();
        });
    }
    return result;
}

QVariantList Mailbox::storedSynapses() const
{
    const QVariantList defaults = {
        QVariantMap{{"from", "orla"}, {"to", "caio"}},
        QVariantMap{{"from", "orla"}, {"to", "lia"}},
        QVariantMap{{"from", "lia"}, {"to", "renato"}},
        QVariantMap{{"from", "orla"}, {"to", "radar"}}
    };
    return settings.value(demo() ? "neuro/demoEdges" : "neuro/edges", demo() ? defaults : QVariantList{}).toList();
}

QVariantMap Mailbox::savedMessages() const
{
    auto cached = settings.value("neuro/snapshots").toMap();
    const auto keys = visibleAccounts();
    for (auto item = cached.begin(); item != cached.end();) {
        if (!keys.contains(item.value().toMap().value("accountKey").toString()))
            item = cached.erase(item);
        else
            ++item;
    }
    for (const auto &message : messages()) {
        const auto node = message.toMap();
        cached.insert(node.value("id").toString(), node);
    }
    return cached;
}

QVariantList Mailbox::neuroNodes() const
{
    const auto cached = savedMessages();
    QSet<QString> connected;
    for (const auto &item : storedSynapses()) {
        const auto edge = item.toMap();
        connected.insert(edge.value("from").toString());
        connected.insert(edge.value("to").toString());
    }
    QVariantList nodes;
    for (auto item = cached.cbegin(); item != cached.cend(); ++item) {
        const auto node = item.value().toMap();
        const auto account = node.value("accountKey").toString();
        const auto rawId = account == "demo" ? item.key() : item.key().mid(item.key().indexOf('/') + 1);
        const auto fields = settings.value("messages/" + account).toMap().value(rawId).toMap();
        const bool pinned = fields.value("linked", node.value("linked")).toBool();
        if (pinned || connected.contains(item.key())) {
            auto entry = node;
            entry.insert("linked", pinned);
            if (fields.contains("tags"))
                entry.insert("tags", fields.value("tags"));
            nodes.push_back(entry);
        }
    }
    return nodes;
}

QVariantList Mailbox::synapses() const
{
    const auto cached = savedMessages();
    QVariantList edges;
    for (const auto &item : storedSynapses()) {
        const auto edge = item.toMap();
        if (cached.contains(edge.value("from").toString()) && cached.contains(edge.value("to").toString()))
            edges.append(item);
    }
    return edges;
}

void Mailbox::saveNode(const QVariantMap &message)
{
    if (demo() || message.isEmpty())
        return;
    auto saved = settings.value("neuro/snapshots").toMap();
    saved.insert(message.value("id").toString(), message);
    settings.setValue("neuro/snapshots", saved);
}

void Mailbox::connectSynapse(const QString &from, const QString &to)
{
    const auto cached = savedMessages();
    if (from == to || !cached.contains(from) || !cached.contains(to))
        return;
    auto edges = storedSynapses();
    for (const auto &item : edges) {
        const auto edge = item.toMap();
        const auto first = edge.value("from").toString();
        const auto second = edge.value("to").toString();
        if ((from == first && to == second) || (from == second && to == first))
            return;
    }
    saveNode(cached.value(from).toMap());
    saveNode(cached.value(to).toMap());
    edges.append(QVariantMap{{"from", from}, {"to", to}});
    settings.setValue(demo() ? "neuro/demoEdges" : "neuro/edges", edges);
    setMessage(from, "linked", true);
    setMessage(to, "linked", true);
    emit notice("synapseAdded");
}

void Mailbox::disconnectSynapse(const QString &from, const QString &to)
{
    auto edges = storedSynapses();
    for (int i = 0; i < edges.size(); ++i) {
        const auto edge = edges.at(i).toMap();
        if (edge.value("from").toString() == from && edge.value("to").toString() == to) {
            edges.removeAt(i);
            settings.setValue(demo() ? "neuro/demoEdges" : "neuro/edges", edges);
            emit changed();
            emit notice("synapseRemoved");
            return;
        }
    }
}

bool Mailbox::onboardingComplete() const
{
    return settings.value("setup/complete", false).toBool();
}

bool Mailbox::groupThreads() const
{
    return settings.value("appearance/groupThreads", true).toBool();
}

bool Mailbox::showCategories() const
{
    return settings.value("appearance/showCategories", true).toBool();
}

QStringList Mailbox::hiddenFolders() const
{
    return settings.value("appearance/hiddenFolders").toStringList();
}

void Mailbox::setGroupThreads(bool enabled)
{
    settings.setValue("appearance/groupThreads", enabled);
    emit settingsChanged();
}

void Mailbox::setShowCategories(bool enabled)
{
    settings.setValue("appearance/showCategories", enabled);
    emit settingsChanged();
}

void Mailbox::setFolderVisible(const QString &folder, bool enabled)
{
    if (!QStringList{"starred", "snoozed", "sent", "archive"}.contains(folder))
        return;
    auto hidden = hiddenFolders();
    hidden.removeAll(folder);
    if (!enabled)
        hidden.append(folder);
    settings.setValue("appearance/hiddenFolders", hidden);
    emit settingsChanged();
}

void Mailbox::completeOnboarding()
{
    settings.setValue("setup/complete", true);
    emit settingsChanged();
}

QString Mailbox::theme() const
{
    return settings.value("appearance/theme", "brand").toString();
}

QString Mailbox::language() const
{
    const QString system = QLocale::system().name().left(2);
    return settings.value("appearance/language",
        QStringList{"en", "es"}.contains(system) ? system : "pt").toString();
}

void Mailbox::setTheme(const QString &value)
{
    if (!QStringList{"brand", "auto", "light", "dark", "retro"}.contains(value))
        return;
    settings.setValue("appearance/theme", value);
    emit settingsChanged();
}

void Mailbox::setLanguage(const QString &value)
{
    if (!QStringList{"pt", "en", "es"}.contains(value))
        return;
    settings.setValue("appearance/language", value);
    emit settingsChanged();
}

void Mailbox::checkTheme()
{
#ifdef Q_OS_LINUX
    const auto state = qEnvironmentVariable("XDG_STATE_HOME", QDir::homePath() + "/.local/state");
    const auto directory = state + "/omarchy/current";
    const auto path = directory + "/theme/colors.toml";
    for (const auto &watched : {state + "/omarchy", directory, directory + "/theme", path}) {
        if (!watcher.files().contains(watched) && !watcher.directories().contains(watched)
            && QFile::exists(watched))
            watcher.addPath(watched);
    }
    QFile file(path);
    QString current;
    if (file.open(QIODevice::ReadOnly)) {
        const QRegularExpression expression(R"rx(^\s*accent\s*=\s*"(#[a-fA-F0-9]{6})")rx",
                                            QRegularExpression::MultilineOption);
        current = expression.match(QString::fromUtf8(file.read(65536))).captured(1);
    }
    if (current != omarchyAccent) {
        omarchyAccent = current;
        emit settingsChanged();
    }
#endif
}

QVariantMap Mailbox::preset(const QString &provider) const
{
    if (provider == "gmail")
        return {{"incoming", "imap.gmail.com"}, {"outgoing", "smtp.gmail.com"}, {"popHost", "pop.gmail.com"}};
    if (provider == "yahoo")
        return {{"incoming", "imap.mail.yahoo.com"}, {"outgoing", "smtp.mail.yahoo.com"},
                {"popHost", "pop.mail.yahoo.com"}};
    return {};
}

void Mailbox::connectAccount(const QVariantMap &fields)
{
    if (working)
        return;
    const auto incomingPort = fields.value("incomingPort").toInt();
    const auto outgoingPort = fields.value("outgoingPort").toInt();
    const auto address = fields.value("address").toString().trimmed();
    const auto secret = fields.value("secret").toString();
    const auto incoming = fields.value("incoming").toString().trimmed();
    const auto outgoing = fields.value("outgoing").toString().trimmed();
    static const QRegularExpression host(R"(^[A-Za-z0-9.-]{1,253}$)");
    if (!validAddress(address) || secret.isEmpty() || secret.size() > 1024 ||
        secret.contains('\r') || secret.contains('\n') || secret.contains(QChar(0)) ||
        !host.match(incoming).hasMatch() || !host.match(outgoing).hasMatch() ||
        incomingPort < 1 || incomingPort > 65535 || outgoingPort < 1 || outgoingPort > 65535) {
        emit notice("accountInvalid");
        return;
    }
    const Account candidate{address, secret, incoming, outgoing, fields.value("pop").toBool(),
                            quint16(incomingPort), quint16(outgoingPort), fields.value("startTls").toBool()};
    const auto key = scope(candidate);
    const auto suppliedProvider = fields.value("provider").toString();
    const auto provider = QStringList{"gmail", "yahoo"}.contains(suppliedProvider) ? suppliedProvider : "other";
    const auto name = fields.value("name").toString().trimmed().left(60);
    auto *job = new QFutureWatcher<MailResult>(this);
    connect(job, &QFutureWatcherBase::finished, this, [this, job, candidate, key, provider, name] {
        const auto result = job->result();
        job->deleteLater();
        working = false;
        if (result.error.isEmpty()) {
            const auto sent = connections.value(key).sent;
            connections.insert(key, {candidate, provider, name, result.messages, sent});
            selectedView = "all";
        }
        emit changed();
        if (result.error.isEmpty()) {
            emit assistantChanged();
            emit connected();
        }
        emit notice(result.error.isEmpty() ? "synced" : result.error);
    });
    working = true;
    job->setFuture(QtConcurrent::run(receiveMail, candidate));
    emit changed();
}

void Mailbox::useDemo()
{
    if (working)
        return;
    connections.clear();
    selectedView = "all";
    emit changed();
    emit assistantChanged();
    emit connected();
}

void Mailbox::disconnectAccount(const QString &key)
{
    if (working || connections.remove(key) == 0)
        return;
    if (demo() || selectedView == key ||
        (selectedView.startsWith("provider:") && visibleAccounts().isEmpty()))
        selectedView = "all";
    emit changed();
    emit assistantChanged();
}

void Mailbox::refresh()
{
    if (working)
        return;
    if (demo()) {
        emit changed();
        emit notice("demoNotice");
        return;
    }
    const auto keys = visibleAccounts();
    if (keys.isEmpty()) {
        emit notice("noAccounts");
        return;
    }
    struct Sync {
        qsizetype remaining;
        QString error;
    };
    auto sync = std::make_shared<Sync>(Sync{keys.size(), {}});
    working = true;
    for (const auto &key : keys) {
        auto *job = new QFutureWatcher<MailResult>(this);
        connect(job, &QFutureWatcherBase::finished, this, [this, job, key, sync] {
            const auto result = job->result();
            job->deleteLater();
            if (result.error.isEmpty())
                connections[key].received = result.messages;
            else if (sync->error.isEmpty())
                sync->error = result.error;
            working = --sync->remaining > 0;
            emit changed();
            if (!working)
                emit notice(sync->error.isEmpty() ? "synced" : sync->error);
        });
        job->setFuture(QtConcurrent::run(receiveMail, connections.value(key).account));
    }
    emit changed();
}

void Mailbox::setMessage(const QString &id, const QString &key, const QVariant &value)
{
    if (id.isEmpty() || !QStringList{"unread", "starred", "linked", "folder", "category", "wake", "tags"}.contains(key))
        return;
    const auto slash = id.indexOf('/');
    const auto accountKey = demo() ? QStringLiteral("demo") : id.left(slash);
    if (!demo() && (slash < 0 || !connections.contains(accountKey)))
        return;
    const auto rawId = demo() ? id : id.mid(slash + 1);
    if (key == "linked" && value.toBool())
        saveNode(savedMessages().value(id).toMap());
    const auto entry = "messages/" + accountKey;
    auto state = settings.value(entry).toMap();
    auto fields = state.value(rawId).toMap();
    fields.insert(key, value);
    state.insert(rawId, fields);
    settings.setValue(entry, state);
    emit changed();
}

void Mailbox::snooze(const QString &id, int minutes)
{
    setMessage(id, "wake", minutes > 0 ?
               QDateTime::currentMSecsSinceEpoch() + qint64(minutes) * 60000 : 0);
}

QVariantMap Mailbox::draft(const QString &key) const
{
    return settings.value("draft/" + draftScope(key)).toMap();
}

void Mailbox::saveDraft(const QString &to, const QString &subject, const QString &body, const QString &scope)
{
    const auto key = "draft/" + draftScope(scope);
    if (to.isEmpty() && subject.isEmpty() && body.isEmpty())
        settings.remove(key);
    else
        settings.setValue(key, QVariantMap{{"to", to}, {"subject", subject}, {"body", body}});
}

void Mailbox::send(const QString &to, const QString &subject, const QString &body,
                   const QString &key, const QString &replyId, const QString &conversation)
{
    if (working)
        return;
    const auto recipient = to.trimmed();
    if (!validAddress(recipient) || subject.size() > 350 || body.toUtf8().size() > 256 * 1024 ||
        (subject.trimmed().isEmpty() && body.trimmed().isEmpty())) {
        emit notice("composeInvalid");
        return;
    }
    const auto accountKey = draftScope(key);
    if (demo()) {
        finishSend(recipient, subject, body, accountKey, conversation);
        return;
    }
    if (!key.isEmpty() && !connections.contains(key)) {
        emit notice("noAccounts");
        return;
    }
    auto *job = new QFutureWatcher<QString>(this);
    connect(job, &QFutureWatcherBase::finished, this, [this, job, recipient, subject, body, accountKey, conversation] {
        const auto error = job->result();
        job->deleteLater();
        working = false;
        if (error.isEmpty())
            finishSend(recipient, subject, body, accountKey, conversation);
        else {
            emit changed();
            emit notice(error);
        }
    });
    working = true;
    job->setFuture(QtConcurrent::run(sendMail, connections.value(accountKey).account, recipient, subject, body, replyId));
    emit changed();
}

void Mailbox::finishSend(const QString &to, const QString &subject, const QString &body, const QString &key, const QString &conversation)
{
    const auto rendered = formatMail(body);
    const QVariantMap message{{"id", QUuid::createUuid().toString(QUuid::WithoutBraces)},
        {"from", to}, {"address", to}, {"subject", subject}, {"body", rendered.plain}, {"html", rendered.html}, {"conversation", conversation},
        {"date", QDateTime::currentDateTime()}, {"folder", "sent"}, {"category", "primary"}};
    if (demo()) {
        auto sentItems = settings.value("demo/sent").toList();
        sentItems.prepend(message);
        while (sentItems.size() > 30)
            sentItems.removeLast();
        settings.setValue("demo/sent", sentItems);
    } else {
        connections[key].sent.prepend(message);
    }
    saveDraft({}, {}, {}, key);
    emit changed();
    emit sent();
    emit notice(demo() ? "demoSent" : "sentNotice");
}

QString Mailbox::preview(const QString &body) const
{
    return formatMail(body).html;
}

bool Mailbox::openLink(const QString &name) const
{
    const QHash<QString, QString> links{
        {"studio", "https://gestaoculturalpro.com.br"},
        {"releases", "https://github.com/cliqueprojeto/CGP-Mail/releases"},
        {"stripe", "https://donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00"}};
    return links.contains(name) && QDesktopServices::openUrl(QUrl(links.value(name)));
}
