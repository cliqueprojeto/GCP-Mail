#pragma once

#include <QString>

struct FormattedMail {
    QString plain;
    QString html;
};

FormattedMail formatMail(const QString &source);
QString safeMailHtml(const QString &source);
