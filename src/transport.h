#pragma once

#include <QString>
#include <QVariantList>

struct Account {
    QString address;
    QString secret;
    QString incoming;
    QString outgoing;
    bool pop = false;
    quint16 incomingPort = 993;
    quint16 outgoingPort = 465;
    bool startTls = false;
};

struct MailResult {
    QVariantList messages;
    QString error;
};

MailResult receiveMail(const Account &account);
QString sendMail(const Account &account, const QString &recipient,
                 const QString &subject, const QString &body, const QString &replyTo = {});
bool validAddress(const QString &address);
QVariantMap decodeMessage(const QByteArray &raw, const QString &id);
