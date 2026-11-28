#pragma once

#include "transport.h"
#include <QFileSystemWatcher>
#include <QObject>
#include <QNetworkAccessManager>
#include <QLockFile>
#include <memory>
#include <QSettings>
#include <QVariantMap>

class Mailbox : public QObject {
    Q_OBJECT
    Q_PROPERTY(QVariantList messages READ messages NOTIFY changed)
    Q_PROPERTY(QString address READ address NOTIFY changed)
    Q_PROPERTY(bool demo READ demo NOTIFY changed)
    Q_PROPERTY(bool busy READ busy NOTIFY changed)
    Q_PROPERTY(bool onboardingComplete READ onboardingComplete NOTIFY settingsChanged)
    Q_PROPERTY(bool groupThreads READ groupThreads WRITE setGroupThreads NOTIFY settingsChanged)
    Q_PROPERTY(bool showCategories READ showCategories WRITE setShowCategories NOTIFY settingsChanged)
    Q_PROPERTY(QStringList hiddenFolders READ hiddenFolders NOTIFY settingsChanged)
    Q_PROPERTY(QString theme READ theme WRITE setTheme NOTIFY settingsChanged)
    Q_PROPERTY(QString language READ language WRITE setLanguage NOTIFY settingsChanged)
    Q_PROPERTY(QString accent READ accent NOTIFY settingsChanged)
    Q_PROPERTY(QVariantList accounts READ accounts NOTIFY changed)
    Q_PROPERTY(QVariantList workspaces READ workspaces NOTIFY changed)
    Q_PROPERTY(QVariantList neuroNodes READ neuroNodes NOTIFY changed)
    Q_PROPERTY(QVariantList synapses READ synapses NOTIFY changed)
    Q_PROPERTY(QString view READ view WRITE setView NOTIFY changed)
    Q_PROPERTY(QVariantMap assistantConfig READ assistantConfig NOTIFY assistantChanged)
    Q_PROPERTY(QVariantList assistantLog READ assistantLog NOTIFY assistantChanged)
    Q_PROPERTY(QVariantList assistantTasks READ assistantTasks NOTIFY assistantChanged)
    Q_PROPERTY(QVariantMap assistantSuggestion READ assistantSuggestion NOTIFY assistantChanged)
    Q_PROPERTY(bool assistantBusy READ assistantBusy NOTIFY assistantChanged)
    Q_PROPERTY(QVariantList schedules READ schedules NOTIFY scheduleChanged)
    Q_PROPERTY(QVariantList segments READ segments NOTIFY scheduleChanged)

public:
    explicit Mailbox(QObject *parent = nullptr);
    QVariantList messages() const;
    QString address() const;
    bool demo() const { return connections.isEmpty(); }
    QString view() const { return selectedView; }
    void setView(const QString &value);
    QVariantList accounts() const;
    QVariantList workspaces() const;
    QVariantList neuroNodes() const;
    QVariantList synapses() const;
    QVariantList schedules() const;
    QVariantList segments() const;
    Q_INVOKABLE bool storeSegment(const QString &name, const QString &recipients);
    Q_INVOKABLE void removeSegment(const QString &id);
    Q_INVOKABLE bool scheduleMail(const QString &recipients, const QString &segment, const QString &subject,
                                  const QString &body, const QString &time, const QString &accountKey);
    Q_INVOKABLE void cancelSchedule(const QString &id);
    QVariantMap assistantConfig() const;
    QVariantList assistantLog() const;
    QVariantList assistantTasks() const;
    QVariantMap assistantSuggestion() const { return suggestion; }
    bool assistantBusy() const { return modelBusy; }
    Q_INVOKABLE void configureAssistant(const QString &endpoint, const QString &model, const QString &key);
    Q_INVOKABLE void askAssistant(const QString &mode, const QString &prompt, const QString &message = {});
    Q_INVOKABLE void completeTask(const QString &id, bool complete);
    Q_INVOKABLE void applySuggestedTags();
    Q_INVOKABLE void classifyMessage(const QString &id);
    Q_INVOKABLE void addTags(const QString &id, const QStringList &tags);
    Q_INVOKABLE void connectSynapse(const QString &from, const QString &to);
    Q_INVOKABLE void disconnectSynapse(const QString &from, const QString &to);
    bool onboardingComplete() const;
    bool groupThreads() const;
    bool showCategories() const;
    QStringList hiddenFolders() const;
    void setGroupThreads(bool enabled);
    void setShowCategories(bool enabled);
    Q_INVOKABLE void setFolderVisible(const QString &folder, bool enabled);
    Q_INVOKABLE void completeOnboarding();
    bool busy() const { return working; }
    QString theme() const;
    QString language() const;
    QString accent() const { return omarchyAccent; }
    Q_INVOKABLE QVariantMap draft(const QString &key = {}) const;
    void setTheme(const QString &value);
    void setLanguage(const QString &value);

    Q_INVOKABLE QVariantMap preset(const QString &provider) const;
    Q_INVOKABLE void connectAccount(const QVariantMap &fields);
    Q_INVOKABLE void useDemo();
    Q_INVOKABLE void disconnectAccount(const QString &key);
    Q_INVOKABLE void saveWorkspace(const QString &key, const QString &name, const QStringList &accounts);
    Q_INVOKABLE void deleteWorkspace(const QString &key);
    Q_INVOKABLE void refresh();
    Q_INVOKABLE void setMessage(const QString &id, const QString &key, const QVariant &value);
    Q_INVOKABLE void snooze(const QString &id, int minutes);
    Q_INVOKABLE void saveDraft(const QString &to, const QString &subject, const QString &body, const QString &key = {});
    Q_INVOKABLE void send(const QString &to, const QString &subject, const QString &body,
                          const QString &key = {}, const QString &replyId = {}, const QString &conversation = {});
    Q_INVOKABLE QString preview(const QString &body) const;
    Q_INVOKABLE bool openLink(const QString &name) const;

signals:
    void changed();
    void settingsChanged();
    void notice(const QString &code);
    void connected();
    void sent();
    void scheduleChanged();
    void scheduleNotice(const QString &code);
    void assistantChanged();
    void assistantNotice(const QString &code);
    void editReady(const QString &result);

private:
    struct Connection {
        Account account;
        QString provider;
        QString name;
        QVariantList received;
        QVariantList sent;
    };
    static QString scope(const Account &account);
    QString draftScope(const QString &key) const;
    QStringList visibleAccounts() const;
    void checkTheme();
    void recoverSchedule();
    void processSchedule();
    QVariantList storedSynapses() const;
    QVariantMap savedMessages() const;
    QString assistantScope() const;
    void addAssistantLog(const QString &scope, const QString &role, const QString &text);
    void addAssistantTasks(const QString &scope, const QString &response);
    std::unique_ptr<QLockFile> queueLock;
    bool modelBusy = false;
    QString modelKey;
    QVariantMap suggestion;
    QNetworkAccessManager modelNetwork;
    void saveNode(const QVariantMap &message);
    void finishSend(const QString &to, const QString &subject, const QString &body,
                    const QString &key, const QString &conversation);
    QMap<QString, Connection> connections;
    QString selectedView = "all";
    bool working = false;
    QSettings settings;
    QFileSystemWatcher watcher;
    QString omarchyAccent;
    QVariantList samples;
};
