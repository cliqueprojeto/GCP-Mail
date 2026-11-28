import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Rectangle {
    id: panel
    required property var api
    required property var paletteSource
    property string status: ""
    readonly property bool compact: width < 650
    color: paletteSource.surface
    Words { id: words; language: panel.api.language }
    function t(key) { return words.get(key) }
    function description(recipients) {
        const counts = {}
        for (const item of recipients)
            counts[item.state] = (counts[item.state] || 0) + 1
        return Object.keys(counts).map(state => counts[state] + " " +
            t(state === "uncertain" ? "uncertainState" : state)).join("   ·   ")
    }
    Connections {
        target: panel.api
        function onScheduleNotice(code) { panel.status = panel.t(code) }
    }
    component Action: Button {
        id: button
        property string glyph
        padding: 10
        implicitHeight: 36
        background: Rectangle {
            radius: 8
            color: button.hovered || button.activeFocus ? panel.paletteSource.selection : panel.paletteSource.paper
            border.color: button.activeFocus ? panel.paletteSource.mintInk : panel.paletteSource.line
        }
        contentItem: RowLayout {
            spacing: 6
            Icons {
                name: button.glyph
                ink: panel.paletteSource.mintInk
                Layout.preferredWidth: 16
                Layout.preferredHeight: 16
            }
            Label { text: button.text; color: panel.paletteSource.ink; font.pixelSize: 12 }
        }
    }
    ColumnLayout {
        anchors.fill: parent
        anchors.margins: panel.compact ? 13 : 24
        spacing: 10
        RowLayout {
            Layout.fillWidth: true
            spacing: 9
            Rectangle {
                Layout.preferredWidth: 41
                Layout.preferredHeight: 41
                radius: 10
                color: panel.paletteSource.selection
                Icons { anchors.centerIn: parent; width: 23; height: 23; name: "calendar"; ink: panel.paletteSource.mintInk }
            }
            Label {
                Layout.fillWidth: true
                text: panel.t("scheduled")
                color: panel.paletteSource.ink
                font.pixelSize: panel.compact ? 24 : 31
                font.weight: Font.Bold
            }
            Action { text: panel.t("segments"); glyph: "people"; onClicked: segmentSettings.open() }
        }
        Label {
            Layout.fillWidth: true
            text: panel.status || panel.t("scheduleNote")
            wrapMode: Text.Wrap
            color: panel.paletteSource.muted
        }
        ListView {
            id: queue
            Layout.fillWidth: true
            Layout.fillHeight: true
            model: panel.api.schedules
            spacing: 8
            clip: true
            ScrollBar.vertical: ScrollBar {}
            delegate: Rectangle {
                id: row
                required property var modelData
                width: ListView.view.width
                height: itemLayout.implicitHeight + 24
                color: panel.paletteSource.paper
                border.color: panel.paletteSource.line
                radius: 10
                ColumnLayout {
                    id: itemLayout
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.top: parent.top
                    anchors.margins: 12
                    spacing: 6
                    Label {
                        Layout.fillWidth: true
                        text: row.modelData.subject || panel.t("noSubject")
                        color: panel.paletteSource.ink
                        elide: Text.ElideRight
                        textFormat: Text.PlainText
                        font.weight: Font.DemiBold
                        font.pixelSize: 15
                    }
                    Label {
                        Layout.fillWidth: true
                        text: Qt.formatDateTime(new Date(Number(row.modelData.time)), "dd/MM/yyyy HH:mm") +
                            " · " + (row.modelData.from || panel.t("demo"))
                        color: panel.paletteSource.muted
                        elide: Text.ElideRight
                        textFormat: Text.PlainText
                    }
                    Label {
                        Layout.fillWidth: true
                        text: panel.description(row.modelData.recipients)
                        wrapMode: Text.Wrap
                        color: panel.paletteSource.ink
                        font.pixelSize: 12
                    }
                    Action {
                        visible: row.modelData.recipients.some(item => item.state === "pending")
                        glyph: "close"
                        text: panel.t("cancelSchedule")
                        onClicked: panel.api.cancelSchedule(row.modelData.id)
                    }
                }
            }
            Label {
                visible: queue.count === 0
                anchors.centerIn: parent
                text: panel.t("noSchedule")
                color: panel.paletteSource.muted
            }
        }
    }

    Popup {
        id: segmentSettings
        parent: Overlay.overlay
        anchors.centerIn: parent
        width: Math.min(parent.width - 24, 515)
        height: Math.min(parent.height - 24, 465)
        modal: true
        padding: 15
        background: Rectangle { color: panel.paletteSource.paper; border.color: panel.paletteSource.line; radius: 12 }
        contentItem: ColumnLayout {
            spacing: 7
            Label { text: panel.t("segments"); color: panel.paletteSource.ink; font.pixelSize: 22; font.weight: Font.Bold }
            ListView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                model: panel.api.segments
                clip: true
                ScrollBar.vertical: ScrollBar {}
                delegate: RowLayout {
                    id: segment
                    required property var modelData
                    width: ListView.view.width
                    Label {
                        Layout.fillWidth: true
                        text: segment.modelData.name + "  ·  " + segment.modelData.recipients.length
                        textFormat: Text.PlainText
                        elide: Text.ElideRight
                        color: panel.paletteSource.ink
                    }
                    Action {
                        glyph: "pencil"
                        Accessible.name: panel.t("edit")
                        onClicked: {
                            name.text = segment.modelData.name
                            addresses.text = segment.modelData.recipients.join("\n")
                        }
                    }
                }
            }
            TextField {
                id: name
                Layout.fillWidth: true
                placeholderText: panel.t("segmentName")
                maximumLength: 65
            }
            ScrollView {
                Layout.fillWidth: true
                Layout.preferredHeight: 102
                clip: true
                TextArea {
                    id: addresses
                    placeholderText: panel.t("recipients")
                    textFormat: TextEdit.PlainText
                    wrapMode: TextEdit.Wrap
                }
            }
            RowLayout {
                Layout.fillWidth: true
                Label {
                    Layout.fillWidth: true
                    visible: !!panel.status
                    text: panel.status
                    wrapMode: Text.Wrap
                    color: panel.paletteSource.muted
                }
                Action {
                    glyph: "check"
                    text: panel.t("save")
                    onClicked: {
                        panel.status = ""
                        if (panel.api.storeSegment(name.text, addresses.text)) {
                            name.clear()
                            addresses.clear()
                        }
                    }
                }
            }
        }
    }
}
