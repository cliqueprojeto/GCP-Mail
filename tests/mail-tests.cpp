#include <QGuiApplication>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QQuickStyle>
#include <QQuickWindow>
#include <QSignalSpy>
#include <QSslCertificate>
#include <QSslConfiguration>
#include <QTemporaryDir>
#include <QtTest>
#include "../src/mailbox.h"
#include "../src/mailformat.h"

class Tests : public QObject {
    Q_OBJECT

private slots:
    void mimeText()
    {
        const QByteArray mail =
            "From: =?ISO-8859-1?Q?Andr=E9?= <andre@example.org>\r\n"
            "Subject: =?UTF-8?B?Q2Fmw6k=?=\r\n"
            "Content-Type: multipart/alternative; boundary=\"test\"\r\n"
            "\r\n--test\r\nContent-Type: text/html\r\n\r\n<b>HTML</b>\r\n"
            "--test\r\nContent-Type: text/plain; charset=UTF-8\r\n"
            "Content-Transfer-Encoding: quoted-printable\r\n\r\n"
            "Ol=C3=A1=\r\n!\r\n--test--\r\n";
        const auto result = decodeMessage(mail, "42:123");
        QCOMPARE(result.value("id").toString(), QString("42:123"));
        QCOMPARE(result.value("subject").toString(), QString("Café"));
        QCOMPARE(result.value("from").toString(), QString("André"));
        QCOMPARE(result.value("address").toString(), QString("andre@example.org"));
        QCOMPARE(result.value("body").toString(), QString("Olá!"));
    }

    void htmlAsText()
    {
        const auto parsed = decodeMessage("Subject: HTML\r\nContent-Type: text/html\r\n\r\n"
            "<p>Oi &amp; até logo.</p><img src='https://tracker.example/a'>", "1");
        QVERIFY(parsed.value("body").toString().startsWith("Oi & até logo."));
        QVERIFY(!parsed.value("body").toString().contains("tracker.example"));
    }

    void invalidAddress()
    {
        QVERIFY(validAddress("nome+rotulo@example.org"));
        QVERIFY(!validAddress("nome@example.org\r\nBcc: outro@example.org"));
        QVERIFY(!validAddress("nome@example"));
    }

    void transportOverTls()
    {
        const auto certificate = QSslCertificate::fromPath(qEnvironmentVariable("GCP_TEST_CERT"));
        QVERIFY(!certificate.isEmpty());
        Account account{"person@example.org", "test-secret", "localhost", "localhost", false,
                        quint16(qEnvironmentVariableIntValue("GCP_TEST_IMAP")),
                        quint16(qEnvironmentVariableIntValue("GCP_TEST_SMTP")), false};

        QCOMPARE(receiveMail(account).error, QString("tls"));
        auto configuration = QSslConfiguration::defaultConfiguration();
        configuration.addCaCertificates(certificate);
        QSslConfiguration::setDefaultConfiguration(configuration);
        const auto imap = receiveMail(account);
        QCOMPARE(imap.error, QString());
        QCOMPARE(imap.messages.size(), 1);
        QCOMPARE(imap.messages.constFirst().toMap().value("id").toString(), QString("42:7"));
        QCOMPARE(imap.messages.constFirst().toMap().value("body").toString(), QString("Hello, fixture."));
        QCOMPARE(imap.messages.constFirst().toMap().value("unread").toBool(), true);

        account.pop = true;
        account.incomingPort = quint16(qEnvironmentVariableIntValue("GCP_TEST_POP"));
        const auto pop = receiveMail(account);
        QCOMPARE(pop.error, QString());
        QCOMPARE(pop.messages.size(), 1);
        QCOMPARE(pop.messages.constFirst().toMap().value("id").toString(), QString("sample-1"));
        QCOMPARE(pop.messages.constFirst().toMap().value("body").toString(), QString("Hello, fixture."));

        QCOMPARE(sendMail(account, "test@example.org", "Olá", "Hello.\n.second"), QString());
        account.startTls = true;
        account.outgoingPort = quint16(qEnvironmentVariableIntValue("GCP_TEST_STARTTLS"));
        QCOMPARE(sendMail(account, "test@example.org", "Olá", "Hello.\n.second"), QString());
    }

    void richMail()
    {
        const auto result = formatMail("# Agenda\n- [x] Reserva\n- [ ] Retorno\n> Obrigado\n---\n"
            "[Site](https://example.org) [Bloqueado](javascript:bad) <raw>");
        QVERIFY(result.html.contains("<h2>Agenda</h2>"));
        QVERIFY(result.html.contains("<ul><li>☑ Reserva</li><li>☐ Retorno</li></ul>"));
        QVERIFY(result.html.contains("<blockquote"));
        QVERIFY(result.html.contains("href=\"https://example.org\""));
        QVERIFY(result.html.contains("&lt;raw&gt;"));
        QVERIFY(!result.html.contains("javascript:"));
        QVERIFY(result.plain.contains("☑ Reserva"));
        QVERIFY(result.plain.contains("Site (https://example.org)"));
        const auto received = safeMailHtml("<h2>Agenda</h2><b>Olá</b><img src='https://tracker.example/a'>"
            "<a href='file:///etc/passwd'>Unsafe</a><a href='https://example.org'>Safe</a>");
        QVERIFY(received.contains("<h2>"));
        QVERIFY(received.contains("<strong>Olá</strong>"));
        QVERIFY(!received.contains("tracker.example"));
        QVERIFY(!received.contains("file:"));
        QVERIFY(received.contains("href=\"https://example.org\""));
    }

    void multiAccountWorkspaces()
    {
        Mailbox mailbox;
        QSignalSpy connected(&mailbox, &Mailbox::connected);
        QVariantMap profile{{"address", "person@example.org"}, {"secret", "test-secret"},
            {"incoming", "localhost"}, {"outgoing", "localhost"}, {"outgoingPort", 465},
            {"name", "Produção"}, {"provider", "gmail"},
            {"incomingPort", qEnvironmentVariableIntValue("GCP_TEST_IMAP")}};
        mailbox.connectAccount(profile);
        QTRY_COMPARE(connected.size(), 1);
        const auto first = mailbox.accounts().constFirst().toMap().value("key").toString();
        profile.insert("pop", true);
        profile.insert("provider", "yahoo");
        profile.insert("name", "Arquivo");
        profile.insert("incomingPort", qEnvironmentVariableIntValue("GCP_TEST_POP"));
        mailbox.connectAccount(profile);
        QTRY_COMPARE(connected.size(), 2);
        QCOMPARE(mailbox.accounts().size(), 2);
        QCOMPARE(mailbox.messages().size(), 2);
        const auto messages = mailbox.messages();
        const auto one = messages.at(0).toMap().value("id").toString();
        const auto two = messages.at(1).toMap().value("id").toString();
        QVERIFY(one != two);
        mailbox.connectSynapse(one, two);
        QCOMPARE(mailbox.neuroNodes().size(), 2);
        QCOMPARE(mailbox.synapses().size(), 1);
        mailbox.setView("provider:gmail");
        QCOMPARE(mailbox.messages().size(), 1);
        QCOMPARE(mailbox.synapses().size(), 0);
        mailbox.saveWorkspace({}, "Produção", {first});
        const auto workspace = mailbox.view();
        QVERIFY(workspace.startsWith("space:"));
        QCOMPARE(mailbox.messages().size(), 1);
        QCOMPARE(mailbox.workspaces().constFirst().toMap().value("name").toString(), QString("Produção"));
        mailbox.saveDraft("destination@example.org", "Produção", "Privado", first);
        const auto second = mailbox.accounts().at(mailbox.accounts().constFirst().toMap().value("key").toString() == first ? 1 : 0)
            .toMap().value("key").toString();
        QVERIFY(mailbox.draft(second).isEmpty());
        mailbox.setView("all");
        mailbox.refresh();
        QTRY_VERIFY(!mailbox.busy());
        QCOMPARE(mailbox.messages().size(), 2);
        mailbox.disconnectSynapse(one, two);
        QCOMPARE(mailbox.synapses().size(), 0);
        QCOMPARE(mailbox.neuroNodes().size(), 2);
        mailbox.disconnectAccount(second);
        QCOMPARE(mailbox.accounts().size(), 1);
        mailbox.deleteWorkspace(workspace);
        QVERIFY(mailbox.workspaces().isEmpty());
    }

    void demoOrganizer()
    {
        Mailbox mailbox;
        const auto first = mailbox.messages().constFirst().toMap();
        const auto id = first.value("id").toString();
        QVERIFY(mailbox.demo());
        mailbox.setMessage(id, "linked", true);
        mailbox.snooze(id, 60);
        QVERIFY(mailbox.messages().constFirst().toMap().value("linked").toBool());
        QVERIFY(mailbox.messages().constFirst().toMap().value("snoozed").toBool());
        mailbox.snooze(id, 0);
        QVERIFY(!mailbox.messages().constFirst().toMap().value("snoozed").toBool());
        mailbox.saveDraft("someone@example.org", "Subject", "Draft");
        QCOMPARE(mailbox.draft().value("body").toString(), QString("Draft"));
        QSignalSpy sent(&mailbox, &Mailbox::sent);
        mailbox.send("someone@example.org", "Subject", "Draft");
        QCOMPARE(sent.size(), 1);
        QCOMPARE(mailbox.draft().size(), 0);
        QCOMPARE(mailbox.messages().constFirst().toMap().value("folder").toString(), QString("sent"));
    }

    void assistantAndTags()
    {
        Mailbox mailbox;
        const auto port = qEnvironmentVariableIntValue("GCP_TEST_MODEL");
        mailbox.configureAssistant(QString("http://127.0.0.1:%1/v1/chat/completions").arg(port),
                                   "fixture-model", "fixture-model-key");
        mailbox.askAssistant("chat", "Olá");
        QTRY_VERIFY(!mailbox.assistantBusy());
        QCOMPARE(mailbox.assistantLog().size(), 2);
        mailbox.askAssistant("tasks", {}, "orla");
        QTRY_VERIFY(!mailbox.assistantBusy());
        QCOMPARE(mailbox.assistantTasks().size(), 1);
        const auto task = mailbox.assistantTasks().constFirst().toMap();
        mailbox.completeTask(task.value("id").toString(), true);
        QVERIFY(mailbox.assistantTasks().constFirst().toMap().value("done").toBool());
        mailbox.askAssistant("tags", {}, "orla");
        QTRY_VERIFY(!mailbox.assistantBusy());
        QCOMPARE(mailbox.assistantSuggestion().value("tags").toStringList(), QStringList({"producao", "prazo"}));
        mailbox.applySuggestedTags();
        mailbox.classifyMessage("orla");
        QSignalSpy revision(&mailbox, &Mailbox::editReady);
        mailbox.askAssistant("edit", "Fix grammar", "original chosen");
        QTRY_COMPARE(revision.size(), 1);
        QCOMPARE(revision.constFirst().constFirst().toString(), QString("Revisão selecionada"));
        QCOMPARE(mailbox.assistantLog().size(), 6);
    }

    void scheduledSegments()
    {
        Mailbox mailbox;
        QVERIFY(mailbox.storeSegment("Produção", "a@example.org, b@example.org"));
        const auto id = mailbox.segments().constFirst().toMap().value("id").toString();
        const auto time = QDateTime::currentDateTime().addSecs(3600).toString("yyyy-MM-dd HH:mm");
        QVERIFY(mailbox.scheduleMail("a@example.org", id, "Agenda", "Corpo", time, {}));
        const auto job = mailbox.schedules().constFirst().toMap();
        QCOMPARE(job.value("recipients").toList().size(), 2);
        mailbox.cancelSchedule(job.value("id").toString());
        auto recipients = mailbox.schedules().constFirst().toMap().value("recipients").toList();
        QCOMPARE(recipients.constFirst().toMap().value("state").toString(), QString("cancelled"));
        QVERIFY(mailbox.scheduleMail("a@example.org", {}, "Agenda", "Corpo", time, {}));
        QSettings state;
        auto jobs = mailbox.schedules();
        auto due = jobs.constFirst().toMap();
        due.insert("time", QDateTime::currentMSecsSinceEpoch() - 1000);
        jobs[0] = due;
        state.setValue("outbox/schedules", jobs);
        state.sync();
        QTRY_COMPARE_WITH_TIMEOUT(mailbox.schedules().constFirst().toMap().value("recipients")
            .toList().constFirst().toMap().value("state").toString(), QString("demoSent"), 4500);
    }

    void interface()
    {
        Mailbox mailbox;
        mailbox.setLanguage("pt");
        QQmlApplicationEngine engine;
        engine.rootContext()->setContextProperty("mailbox", &mailbox);
        engine.rootContext()->setContextProperty("suppressSetup", true);
        engine.load(QUrl("qrc:/Main.qml"));
        QVERIFY(!engine.rootObjects().isEmpty());
        auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().constFirst());
        QVERIFY(window);
        window->requestActivate();
        QTRY_VERIFY(window->isActive());
        QTest::keyClick(window, Qt::Key_K, Qt::ControlModifier);
        auto *search = window->findChild<QObject *>("search");
        QVERIFY(search);
        QTRY_VERIFY(search->property("activeFocus").toBool());
        QTest::keyClick(window, Qt::Key_R);
        QCOMPARE(search->property("text").toString(), QString("r"));

        QTest::keyClick(window, Qt::Key_N, Qt::ControlModifier);
        auto *composer = window->findChild<QObject *>("composer");
        QVERIFY(composer);
        QTRY_VERIFY(composer->property("opened").toBool());
        auto *body = composer->findChild<QObject *>("composeBody");
        QVERIFY(body);
        QVERIFY(QMetaObject::invokeMethod(body, "forceActiveFocus"));
        QTRY_VERIFY(body->property("activeFocus").toBool());
        QTest::keyClick(window, Qt::Key_Slash);
        QCOMPARE(body->property("text").toString(), QString("/"));
        auto *templates = composer->findChild<QObject *>("templateMenu");
        QVERIFY(templates);
        QTRY_VERIFY(templates->property("opened").toBool());
        QTest::keyClick(window, Qt::Key_Down);
        QTest::keyClick(window, Qt::Key_Return);
        QTRY_VERIFY(body->property("text").toString().startsWith("Olá,"));
        QCOMPARE(mailbox.draft().value("body").toString(), body->property("text").toString());

        composer->setProperty("showingPreview", true);
        auto *preview = composer->findChild<QObject *>("previewText");
        QVERIFY(preview);
        QTRY_VERIFY(preview->property("text").toString().contains("Olá,"));
        QMetaObject::invokeMethod(composer, "close");
        QTRY_VERIFY(!composer->property("opened").toBool());

        auto *graph = window->findChild<QObject *>("neuroGraph");
        QVERIFY(graph);
        window->setProperty("section", "links");
        QTRY_VERIFY(graph->property("visible").toBool());
        QTRY_VERIFY(!graph->property("selected").toString().isEmpty());
        QTRY_VERIFY(graph->property("zoom").toReal() > 0.7);
        QCOMPARE(graph->property("edges").toList().size(), 4);
        QVERIFY(QMetaObject::invokeMethod(graph, "openMessage", Q_ARG(QVariant,
            mailbox.neuroNodes().constFirst())));
        QCOMPARE(window->property("section").toString(), QString("linkedMessage"));

        window->resize(402, 760);
        QTRY_VERIFY(window->property("narrow").toBool());
        mailbox.setLanguage("es");
        mailbox.setTheme("retro");
        QTRY_VERIFY(window->property("retro").toBool());
        auto *wizard = window->findChild<QObject *>("onboarding");
        QVERIFY(wizard && QMetaObject::invokeMethod(wizard, "open"));
        QTRY_VERIFY(wizard->property("opened").toBool());
        wizard->setProperty("step", 1);
        mailbox.setGroupThreads(false);
        mailbox.setShowCategories(false);
        mailbox.setFolderVisible("archive", false);
        QVERIFY(mailbox.hiddenFolders().contains("archive"));
        QVERIFY(!mailbox.groupThreads());
        QVERIFY(!mailbox.showCategories());
    }
};

int main(int argc, char **argv)
{
    QTemporaryDir home;
    if (!home.isValid())
        return 1;
    qputenv("XDG_CONFIG_HOME", home.path().toUtf8());
    qputenv("XDG_STATE_HOME", home.path().toUtf8());
    qputenv("XDG_DATA_HOME", home.path().toUtf8());
    QGuiApplication app(argc, argv);
    app.setOrganizationName("GCP-Mail Tests");
    app.setApplicationName("GCP-Mail");
    QQuickStyle::setStyle("Material");
    Tests tests;
    return QTest::qExec(&tests, argc, argv);
}

#include "mail-tests.moc"
