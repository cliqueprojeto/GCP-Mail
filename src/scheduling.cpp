#include "mailbox.h"

#include <QDateTime>
#include <QFutureWatcher>
#include <QRegularExpression>
#include <QUuid>
#include <QtConcurrentRun>

namespace {
constexpr int recipientLimit = 100;

QStringList parseRecipients(const QString &input)
{
    static const QRegularExpression separator(R"([,;\s]+)");
    QStringList result;
    for (const auto &value : input.split(separator, Qt::SkipEmptyParts)) {
        if (!validAddress(value))
            return {};
        if (!result.contains(value, Qt::CaseInsensitive))
            result.append(value);
    }
    return result;
}

bool waiting(const QVariantMap &recipient)
{
    return recipient.value("state") == "pending" || recipient.value("state") == "sending";
}
}

QVariantList Mailbox::schedules() const
{
    return settings.value("outbox/schedules").toList();
}

QVariantList Mailbox::segments() const
{
    return settings.value("outbox/segments").toList();
}

bool Mailbox::storeSegment(const QString &name, const QString &recipients)
{
    const auto title = name.trimmed().left(65);
    const auto addresses = parseRecipients(recipients);
    if (title.isEmpty() || addresses.isEmpty() || addresses.size() > recipientLimit) {
        emit scheduleNotice("segmentInvalid");
        return false;
    }
    auto entries = segments();
    for (auto &entry : entries) {
        auto record = entry.toMap();
        if (record.value("name").toString().compare(title, Qt::CaseInsensitive) == 0) {
            record.insert("recipients", addresses);
            entry = record;
            settings.setValue("outbox/segments", entries);
            emit scheduleChanged();
            return true;
        }
    }
    entries.append(QVariantMap{{"id", QUuid::createUuid().toString(QUuid::WithoutBraces)},
                               {"name", title}, {"recipients", addresses}});
    settings.setValue("outbox/segments", entries);
    emit scheduleChanged();
    return true;
}

void Mailbox::removeSegment(const QString &id)
{
    auto entries = segments();
    for (int i = 0; i < entries.size(); ++i) {
        if (entries.at(i).toMap().value("id") == id) {
            entries.removeAt(i);
            settings.setValue("outbox/segments", entries);
            emit scheduleChanged();
            return;
        }
    }
}

bool Mailbox::scheduleMail(const QString &recipients, const QString &segment, const QString &subject,
                           const QString &body, const QString &time, const QString &accountKey)
{
    if (!queueLock || !queueLock->isLocked()) {
        emit scheduleNotice("scheduleLocked");
        return false;
    }
    const auto deadline = QDateTime::fromString(time.trimmed(), "yyyy-MM-dd HH:mm");
    auto addresses = parseRecipients(recipients);
    if (!deadline.isValid() || deadline <= QDateTime::currentDateTime() || (!demo() && !connections.contains(accountKey)) ||
        (!recipients.trimmed().isEmpty() && addresses.isEmpty()) || subject.size() > 350 ||
        body.toUtf8().size() > 256 * 1024 || (subject.trimmed().isEmpty() && body.trimmed().isEmpty())) {
        emit scheduleNotice("scheduleInvalid");
        return false;
    }
    for (const auto &entry : segments()) {
        const auto group = entry.toMap();
        if (!segment.isEmpty() && group.value("id") == segment) {
            for (const auto &address : group.value("recipients").toStringList()) {
                if (!addresses.contains(address, Qt::CaseInsensitive))
                    addresses.append(address);
            }
        }
    }
    if (addresses.isEmpty() || addresses.size() > recipientLimit) {
        emit scheduleNotice("segmentInvalid");
        return false;
    }
    auto list = schedules();
    if (list.size() >= 150) {
        for (int i = list.size() - 1; i >= 0 && list.size() >= 150; --i) {
            bool complete = true;
            for (const auto &recipient : list.at(i).toMap().value("recipients").toList())
                complete = complete && !waiting(recipient.toMap());
            if (complete)
                list.removeAt(i);
        }
        if (list.size() >= 150) {
            emit scheduleNotice("scheduleLimit");
            return false;
        }
    }
    QVariantList details;
    for (const auto &address : addresses)
        details.push_back(QVariantMap{{"address", address}, {"state", "pending"}});
    list.prepend(QVariantMap{{"id", QUuid::createUuid().toString(QUuid::WithoutBraces)},
        {"account", demo() ? QString("demo") : accountKey}, {"from", demo() ? QString() : connections.value(accountKey).account.address},
        {"subject", subject}, {"body", body}, {"time", deadline.toMSecsSinceEpoch()},
        {"recipients", details}});
    settings.setValue("outbox/schedules", list);
    settings.sync();
    if (settings.status() != QSettings::NoError) {
        emit scheduleNotice("scheduleStorageError");
        return false;
    }
    saveDraft({}, {}, {}, accountKey);
    emit scheduleChanged();
    emit scheduleNotice("scheduleSaved");
    return true;
}

void Mailbox::cancelSchedule(const QString &id)
{
    if (!queueLock || !queueLock->isLocked()) {
        emit scheduleNotice("scheduleLocked");
        return;
    }
    auto jobs = schedules();
    for (auto &entry : jobs) {
        auto job = entry.toMap();
        if (job.value("id") != id)
            continue;
        auto recipients = job.value("recipients").toList();
        for (auto &item : recipients) {
            auto recipient = item.toMap();
            if (recipient.value("state") == "pending") {
                recipient.insert("state", "cancelled");
                item = recipient;
            }
        }
        job.insert("recipients", recipients);
        entry = job;
        settings.setValue("outbox/schedules", jobs);
        settings.sync();
        emit scheduleChanged();
        return;
    }
}

void Mailbox::recoverSchedule()
{
    auto jobs = schedules();
    bool changed = false;
    for (auto &item : jobs) {
        auto job = item.toMap();
        auto recipients = job.value("recipients").toList();
        bool altered = false;
        for (auto &entry : recipients) {
            auto recipient = entry.toMap();
            if (recipient.value("state") == "sending") {
                recipient.insert("state", "uncertain");
                entry = recipient;
                altered = true;
            }
        }
        if (altered) {
            job.insert("recipients", recipients);
            item = job;
            changed = true;
        }
    }
    if (changed) {
        settings.setValue("outbox/schedules", jobs);
        settings.sync();
    }
}

void Mailbox::processSchedule()
{
    if (working)
        return;
    auto jobs = schedules();
    const auto now = QDateTime::currentMSecsSinceEpoch();
    const auto complete = [this](const QString &id, int index, const QString &status) {
        auto current = schedules();
        for (auto &item : current) {
            auto job = item.toMap();
            if (job.value("id") != id)
                continue;
            auto recipients = job.value("recipients").toList();
            auto recipient = recipients.at(index).toMap();
            recipient.insert("state", status);
            recipients[index] = recipient;
            job.insert("recipients", recipients);
            item = job;
            settings.setValue("outbox/schedules", current);
            settings.sync();
            emit scheduleChanged();
            return;
        }
    };
    int nextJob = -1;
    int nextRecipient = -1;
    qint64 nextTime = 0;
    for (int i = 0; i < jobs.size(); ++i) {
        const auto job = jobs.at(i).toMap();
        const auto key = job.value("account").toString();
        const auto time = job.value("time").toLongLong();
        if (time > now || (nextJob >= 0 && time > nextTime) ||
            (key == "demo" ? !demo() : !connections.contains(key)))
            continue;
        const auto recipients = job.value("recipients").toList();
        for (int recipient = 0; recipient < recipients.size(); ++recipient) {
            if (recipients.at(recipient).toMap().value("state") == "pending") {
                nextJob = i;
                nextRecipient = recipient;
                nextTime = time;
                break;
            }
        }
    }
    if (nextJob < 0)
        return;
    const auto job = jobs.at(nextJob).toMap();
    const auto key = job.value("account").toString();
    const auto id = job.value("id").toString();
    const auto to = job.value("recipients").toList().at(nextRecipient).toMap().value("address").toString();
    if (key == "demo") {
        complete(id, nextRecipient, "demoSent");
        return;
    }
    complete(id, nextRecipient, "sending");
    if (settings.status() != QSettings::NoError) {
        emit scheduleNotice("scheduleStorageError");
        return;
    }
    auto *watcher = new QFutureWatcher<QString>(this);
    connect(watcher, &QFutureWatcherBase::finished, this, [this, watcher, complete, id, nextRecipient] {
        const auto error = watcher->result();
        watcher->deleteLater();
        working = false;
        complete(id, nextRecipient, error.isEmpty() ? "delivered" :
                                     error == "uncertain" ? "uncertain" : "failed");
        emit changed();
    });
    working = true;
    watcher->setFuture(QtConcurrent::run(sendMail, connections.value(key).account, to,
        job.value("subject").toString(), job.value("body").toString(), QString{}));
    emit changed();
}
