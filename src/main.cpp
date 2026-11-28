#include <QGuiApplication>
#include <QIcon>
#include <QFontDatabase>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QQuickStyle>
#include <QQuickWindow>
#include <QStandardPaths>
#include <QTimer>
#include "mailbox.h"

int main(int argc, char *argv[])
{
    QGuiApplication app(argc, argv);
    app.setOrganizationName("GestaoCulturalPro");
    app.setApplicationName("GCP-Mail");
    if (QFontDatabase::hasFamily("Inter"))
        app.setFont(QFont("Inter"));
    app.setApplicationVersion("0.1.0");
    app.setDesktopFileName("gcp-mail");
    app.setWindowIcon(QIcon(":/gcp-mail.svg"));
    QQuickStyle::setStyle("Material");

    Mailbox mailbox;
    QQmlApplicationEngine engine;
    engine.rootContext()->setContextProperty("mailbox", &mailbox);
    engine.rootContext()->setContextProperty("suppressSetup",
        app.arguments().contains("--screenshot") || app.arguments().contains("--compact"));
    engine.load(QUrl("qrc:/Main.qml"));
    if (engine.rootObjects().isEmpty())
        return 1;

    const auto args = app.arguments();
    if (args.contains("--compact")) {
        if (auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().constFirst()))
            window->resize(402, 760);
    }
    if (args.contains("--neuro"))
        engine.rootObjects().constFirst()->setProperty("section", "links");
    const int screenshot = args.indexOf("--screenshot");
    if (screenshot > 0 && screenshot + 1 < args.size()) {
        auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().constFirst());
        if (!window)
            return 1;
        QTimer::singleShot(800, window, [window, &app, args, screenshot] {
            app.exit(window->grabWindow().save(args.at(screenshot + 1)) ? 0 : 1);
        });
    }
    return app.exec();
}
