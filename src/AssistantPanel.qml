import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Rectangle {
    id: panel
    required property var api
    required property var paletteSource
    property string status: ""
    property string page: "chat"
    readonly property bool compact: width < 700
    color: paletteSource.surface
    Words { id: words; language: panel.api.language }
    function t(key) { return words.get(key) }

    Connections {
        target: panel.api
        function onAssistantNotice(code) { panel.status = panel.t(code) }
    }

    component Action: Button {
        id: button
        property string glyph: ""
        property bool selected: false
        property bool primary: false
        padding: 10
        implicitHeight: 39
        icon.width: 0
        background: Rectangle {
            radius: 8
            color: button.primary || button.selected ? panel.paletteSource.selection : panel.paletteSource.paper
            border.color: button.activeFocus || button.hovered ? panel.paletteSource.mintInk : panel.paletteSource.line
            opacity: button.enabled ? 1 : 0.6
        }
        contentItem: RowLayout {
            spacing: 6
            Icons {
                visible: !!button.glyph
                name: button.glyph
                ink: panel.paletteSource.mintInk
                Layout.preferredWidth: 16
                Layout.preferredHeight: 16
            }
            Label {
                text: button.text
                color: panel.paletteSource.ink
                font.pixelSize: 12
                font.weight: Font.DemiBold
                textFormat: Text.PlainText
            }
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
                Layout.preferredWidth: 40
                Layout.preferredHeight: 40
                radius: 10
                color: panel.paletteSource.selection
                Icons { anchors.centerIn: parent; name: "spark"; ink: panel.paletteSource.mintInk; width: 24; height: 24 }
            }
            Label {
                Layout.fillWidth: true
                text: panel.t("assistant")
                color: panel.paletteSource.ink
                font.pixelSize: panel.compact ? 23 : 30
                font.weight: Font.Bold
                elide: Text.ElideRight
            }
            Action {
                text: panel.compact ? "" : panel.t("assistantConfig")
                glyph: "settings"
                Accessible.name: panel.t("assistantConfig")
                onClicked: config.open()
            }
        }
        RowLayout {
            spacing: 6
            Action { text: panel.t("chat"); glyph: "mail"; selected: panel.page === "chat"; onClicked: panel.page = "chat" }
            Action { text: panel.t("tasks"); glyph: "check"; selected: panel.page === "tasks"; onClicked: panel.page = "tasks" }
        }
        Rectangle {
            Layout.fillWidth: true
            Layout.fillHeight: true
            color: panel.paletteSource.paper
            border.color: panel.paletteSource.line
            radius: 12
            clip: true

            ListView {
                id: chat
                visible: panel.page === "chat"
                anchors.fill: parent
                anchors.margins: 10
                spacing: 8
                clip: true
                model: panel.api.assistantLog
                onCountChanged: Qt.callLater(positionViewAtEnd)
                ScrollBar.vertical: ScrollBar {}
                delegate: Item {
                    id: entry
                    required property var modelData
                    width: ListView.view.width
                    height: bubble.height
                    Rectangle {
                        id: bubble
                        x: entry.modelData.role === "user" ? entry.width - width - 6 : 4
                        width: Math.min(entry.width - 20, Math.max(140, entry.width * 0.82))
                        height: content.implicitHeight + 22
                        radius: 10
                        border.color: panel.paletteSource.line
                        color: entry.modelData.role === "user" ? panel.paletteSource.selection : panel.paletteSource.surface
                        TextEdit {
                            id: content
                            x: 11
                            y: 11
                            width: parent.width - 22
                            text: entry.modelData.text
                            textFormat: TextEdit.PlainText
                            wrapMode: TextEdit.Wrap
                            readOnly: true
                            selectByMouse: true
                            color: panel.paletteSource.ink
                            font.pixelSize: 14
                        }
                    }
                }
            }
            ListView {
                id: taskList
                visible: panel.page === "tasks"
                anchors.fill: parent
                anchors.margins: 10
                spacing: 4
                model: panel.api.assistantTasks
                clip: true
                ScrollBar.vertical: ScrollBar {}
                delegate: CheckBox {
                    id: task
                    required property var modelData
                    width: ListView.view.width
                    height: Math.max(44, contentItem.implicitHeight + 15)
                    checked: modelData.done
                    text: modelData.text
                    onToggled: panel.api.completeTask(modelData.id, checked)
                    contentItem: Label {
                        text: task.text
                        leftPadding: 42
                        wrapMode: Text.Wrap
                        textFormat: Text.PlainText
                        font.strikeout: task.checked
                        color: panel.paletteSource.ink
                    }
                }
                Label {
                    visible: taskList.count === 0
                    anchors.centerIn: parent
                    width: parent.width - 24
                    text: panel.t("noTasks")
                    color: panel.paletteSource.muted
                    horizontalAlignment: Text.AlignHCenter
                    wrapMode: Text.Wrap
                }
            }
        }
        RowLayout {
            visible: !!panel.api.assistantSuggestion.tags?.length
            Layout.fillWidth: true
            Label {
                Layout.fillWidth: true
                text: Array.from(panel.api.assistantSuggestion.tags || []).map(tag => "#" + tag).join("   ")
                textFormat: Text.PlainText
                color: panel.paletteSource.muted
                elide: Text.ElideRight
            }
            Action { text: panel.t("applyTags"); glyph: "tag"; onClicked: panel.api.applySuggestedTags() }
        }
        Label {
            Layout.fillWidth: true
            visible: !!panel.status || panel.api.assistantBusy
            text: panel.api.assistantBusy ? panel.t("assistantWaiting") : panel.status
            wrapMode: Text.Wrap
            color: panel.paletteSource.muted
            font.pixelSize: 12
        }
        RowLayout {
            visible: panel.page === "chat"
            Layout.fillWidth: true
            TextField {
                id: prompt
                Layout.fillWidth: true
                placeholderText: panel.t("ask")
                maximumLength: 14000
                onAccepted: submit.click()
            }
            Action {
                id: submit
                text: panel.t("askAction")
                glyph: "send"
                primary: true
                enabled: !panel.api.assistantBusy && !!prompt.text.trim()
                onClicked: {
                    panel.status = ""
                    panel.api.askAssistant("chat", prompt.text, "")
                    if (panel.api.assistantBusy)
                        prompt.clear()
                }
            }
        }
    }

    Popup {
        id: config
        parent: Overlay.overlay
        anchors.centerIn: parent
        width: Math.min(parent.width - 24, 500)
        padding: 16
        modal: true
        background: Rectangle { color: panel.paletteSource.paper; radius: 12; border.color: panel.paletteSource.line }
        onAboutToShow: {
            url.text = panel.api.assistantConfig.endpoint
            model.text = panel.api.assistantConfig.model
        }
        contentItem: ColumnLayout {
            spacing: 7
            Label { text: panel.t("assistantConfig"); font.pixelSize: 21; font.weight: Font.Bold; color: panel.paletteSource.ink }
            TextField {
                id: url
                Layout.fillWidth: true
                placeholderText: panel.t("modelEndpoint")
                inputMethodHints: Qt.ImhUrlCharactersOnly
            }
            TextField { id: model; Layout.fillWidth: true; placeholderText: panel.t("modelName") }
            TextField { id: token; Layout.fillWidth: true; placeholderText: panel.t("apiKey"); echoMode: TextInput.Password }
            Label {
                Layout.fillWidth: true
                text: panel.status || panel.t("modelHelp")
                color: panel.paletteSource.muted
                wrapMode: Text.Wrap
            }
            RowLayout {
                Action {
                    text: panel.t("testModel")
                    glyph: "target"
                    enabled: !panel.api.assistantBusy
                    onClicked: {
                        panel.api.configureAssistant(url.text, model.text, token.text)
                        panel.status = ""
                        panel.api.askAssistant("test", "", "")
                    }
                }
                Item { Layout.fillWidth: true }
                Action {
                    text: panel.t("save")
                    glyph: "check"
                    primary: true
                    enabled: !panel.api.assistantBusy
                    onClicked: { panel.api.configureAssistant(url.text, model.text, token.text); config.close() }
                }
            }
        }
    }
}
