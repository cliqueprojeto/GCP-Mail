QT += quick quickcontrols2 testlib network concurrent svg
CONFIG += testcase c++17
TARGET = mail-tests
SOURCES += ../src/assistant.cpp ../src/scheduling.cpp mail-tests.cpp ../src/transport.cpp ../src/mailformat.cpp ../src/mailbox.cpp
HEADERS += ../src/transport.h ../src/mailformat.h ../src/mailbox.h
RESOURCES += ../src/assistant.cpp ../src/scheduling.cpp ../src/resources.qrc
