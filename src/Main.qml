import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

ApplicationWindow {
    id: app
    width: 1360
    height: 850
    minimumWidth: 360
    minimumHeight: 580
    visible: true
    title: "GCP-Mail"
    color: surface
    Material.theme: dark ? Material.Dark : Material.Light
    Material.accent: accent
    Material.background: paper
    Material.foreground: ink

    property string section: "inbox"
    property string category: "primary"
    property string selectedId: "orla"
    property bool narrowReader: false
    property bool onlyUnread: false
    property bool narrow: width < 880
    property bool dark: mailbox.theme === "dark" || mailbox.theme === "retro" ||
                        ((mailbox.theme === "auto" || mailbox.theme === "brand") && Qt.styleHints.colorScheme === Qt.ColorScheme.Dark)
    property bool retro: mailbox.theme === "retro"
    property color accent: retro ? "#f1c36c" : mailbox.theme === "auto" && mailbox.accent.length > 0
                           ? mailbox.accent : dark ? "#baa9ff" : "#5e3feb"
    property color mintInk: dark ? accent : "#5132cb"
    property color shell: retro ? "#1b2019" : "#20163c"
    property color shellActive: retro ? "#343a28" : "#3c2c62"
    property color paper: dark ? (retro ? "#20251c" : "#201832") : "#ffffff"
    property color surface: dark ? (retro ? "#292f23" : "#291f41") : "#f8f6fc"
    property color line: dark ? (retro ? "#3e4731" : "#42345d") : "#e9e3f3"
    property color ink: dark ? (retro ? "#f5ebcb" : "#f4efff") : "#241b38"
    property color muted: dark ? (retro ? "#bbb79a" : "#c9bddf") : "#655a79"
    property color selection: dark ? (retro ? "#363e28" : "#3a2a5f") : "#eee8ff"
    property color accentText: (accent.r * 0.2126 + accent.g * 0.7152 + accent.b * 0.0722) > 0.53 ? "#211633" : "#ffffff"
    property var visibleMessages: filterMessages(section === "linkedMessage" ? mailbox.neuroNodes : mailbox.messages,
                                                section, category, search.text, onlyUnread)
    property var filtered: collapseThreads(visibleMessages, mailbox.groupThreads && section !== "linkedMessage")
    property var conversation: threadMembers(current, mailbox.messages)
    readonly property var optionalFolders: ["starred", "snoozed", "sent", "archive"]
    readonly property var themeOptions: ["brand", "auto", "light", "dark", "retro"]
    readonly property var languageOptions: ["pt", "en", "es"]
    property var current: mailbox.messages.find(m => m.id === selectedId) ||
                          mailbox.neuroNodes.find(m => m.id === selectedId) || null
    property var related: mailbox.synapses.filter(edge => edge.from === selectedId || edge.to === selectedId)
        .map(edge => mailbox.neuroNodes.find(message => message.id === (edge.from === selectedId ? edge.to : edge.from)))
        .filter(message => !!message)
    property var tagNames: availableTags(mailbox.messages)
    property int inboxUnread: mailbox.messages.filter(m => m.folder === "inbox" && m.unread && !m.snoozed).length
    readonly property var tabs: ["primary", "updates", "promotions"]
    readonly property var folders: [
        { name: "inbox", icon: "inbox" }, { name: "starred", icon: "star" },
        { name: "snoozed", icon: "clock" }, { name: "sent", icon: "send" },
        { name: "draft", icon: "pencil" }, { name: "archive", icon: "archive" }
    ]

    Words { id: words; language: mailbox.language }

    function word(key) { return words.get(key) }
    function availableTags(messages) {
        const tags = []
        for (const message of messages)
            for (const tag of (message.tags || []))
                if (!tags.includes(tag))
                    tags.push(tag)
        return tags.sort()
    }
    function providerName(provider) {
        return provider === "gmail" ? "Gmail" : provider === "yahoo" ? "Yahoo" : word("server")
    }
    function providerGlyph(provider) {
        return provider === "gmail" || provider === "yahoo" ? provider : "mail"
    }
    function threadKey(message) {
        return message && message.conversation ? message.accountKey + "|" + message.conversation : ""
    }
    function threadMembers(message, messages) {
        const key = threadKey(message)
        if (!key)
            return []
        return messages.filter(item => item.id !== message.id && threadKey(item) === key)
    }
    function collapseThreads(messages, collapse) {
        if (!collapse)
            return messages
        const rows = [], grouped = {}
        for (const message of messages) {
            const key = threadKey(message)
            if (!key) {
                rows.push(message)
            } else if (grouped[key]) {
                grouped[key].threadIds.push(message.id)
            } else {
                const row = Object.assign({}, message, {threadIds: [message.id]})
                rows.push(row)
                grouped[key] = row
            }
        }
        return rows
    }
    function rowSelected(message) {
        return message.id === selectedId || (message.threadIds || []).includes(selectedId)
    }
    function scopeName() {
        if (mailbox.view.startsWith("provider:"))
            return providerName(mailbox.view.slice(9))
        const entry = [...mailbox.workspaces, ...mailbox.accounts].find(item => item.key === mailbox.view)
        return entry?.name || word(mailbox.demo ? "displayName" : "allAccounts")
    }
    function scopeGlyph() {
        if (mailbox.view.startsWith("space:"))
            return "spaces"
        if (mailbox.view.startsWith("provider:"))
            return providerGlyph(mailbox.view.slice(9))
        const account = mailbox.accounts.find(item => item.key === mailbox.view)
        return account ? providerGlyph(account.provider) : "layers"
    }
    function openScope(view) {
        mailbox.view = view
        navigate("inbox")
        category = "primary"
        scopeDialog.close()
    }
    function chooseSenders(reply) {
        if (mailbox.demo)
            return []
        if (reply && current)
            return mailbox.accounts
        const view = mailbox.view
        if (view.startsWith("provider:"))
            return mailbox.accounts.filter(account => account.provider === view.slice(9))
        if (view.startsWith("space:")) {
            const space = mailbox.workspaces.find(item => item.key === view)
            return mailbox.accounts.filter(account => space?.accounts.includes(account.key))
        }
        return view === "all" ? mailbox.accounts : mailbox.accounts.filter(account => account.key === view)
    }
    function subjectOf(message) { return message.subject || word("noSubject") }
    function formatDate(value) {
        if (!value)
            return ""
        if (value === "Ontem")
            return word("yesterday")
        if (value === "Qui")
            return word("thursday")
        if (typeof value === "string")
            return value
        return value.toLocaleString(Qt.locale(mailbox.language), Locale.ShortFormat)
    }
    function initials(name) {
        return (name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase()
    }
    function filterMessages(messages, view, tab, query, unreads) {
        const term = query.trim().toLocaleLowerCase()
        const tag = term.startsWith("tag:") ? term.slice(4).trim() : ""
        return messages.filter(message => {
            if (tag.length)
                return (!unreads || message.unread) && Array.from(message.tags || []).includes(tag)
            if (term)
                return (!unreads || message.unread) &&
                    [message.from, message.address, message.subject, message.body].join(" ").toLocaleLowerCase().includes(term)
            if (unreads && !message.unread)
                return false
            if (view === "inbox")
                return message.folder === "inbox" && !message.snoozed && (!mailbox.showCategories || message.category === tab)
            if (view === "linkedMessage")
                return true
            if (view === "starred" || view === "snoozed")
                return !!message[view]
            return message.folder === view
        })
    }
    function reconcileSelection() {
        if (!filtered.some(message => rowSelected(message)))
            selectedId = narrow || filtered.length === 0 ? "" : filtered[0].id
        if (!selectedId)
            narrowReader = false
    }
    function navigate(view) {
        if (view === "draft") {
            composeMessage(false)
            return
        }
        search.clear()
        section = view
        onlyUnread = false
        narrowReader = false
        reconcileSelection()
    }
    function openFromGraph(message) {
        if (!message)
            return
        search.clear()
        onlyUnread = false
        section = "linkedMessage"
        activate(message)
    }
    function askAboutMessage(mode) {
        const id = current?.id
        if (!id)
            return
        navigate("assistant")
        assistantPage.page = mode === "tasks" ? "tasks" : "chat"
        assistantPage.status = ""
        mailbox.askAssistant(mode, "", id)
    }
    function connectFromReader(message) {
        if (!message)
            return
        mailbox.setMessage(message.id, "linked", true)
        navigate("links")
        neuroGraph.beginSynapse(message.id)
    }
    function activate(message) {
        selectedId = message.id
        narrowReader = true
        if (message.unread && !onlyUnread)
            mailbox.setMessage(message.id, "unread", false)
    }
    function composeMessage(reply) {
        if (composer.visible)
            return
        composer.senders = chooseSenders(reply)
        composer.sendKey = reply && current ? current.accountKey : composer.senders[0]?.key || ""
        composer.replyTo = reply ? current : null
        composer.loadDraft()
        composer.open()
    }

    onFilteredChanged: reconcileSelection()
    Component.onCompleted: {
        if (!suppressSetup && !mailbox.onboardingComplete)
            onboarding.open()
    }
    Connections {
        target: mailbox
        function onNotice(code) {
            if (composer.visible)
                composer.feedback = app.word(code)
            else if (accountDialog.visible)
                accountDialog.feedback = app.word(code)
            else {
                toastText.text = app.word(code)
                toast.open()
                toastTimeout.restart()
            }
        }
        function onConnected() {
            accountDialog.close()
            app.navigate("inbox")
            app.category = "primary"
        }
        function onSent() { composer.close() }
        function onAssistantNotice(code) {
            if (editSelection.visible)
                editSelection.error = app.word(code)
        }
        function onScheduleNotice(code) {
            if (scheduleDialog.visible)
                scheduleDialog.feedback = app.word(code)
        }
        function onEditReady(result) {
            if (editSelection.visible)
                editSelection.revision = result
        }
    }

    Shortcut { sequence: "Ctrl+N"; onActivated: app.composeMessage(false) }
    Shortcut { sequence: "Ctrl+K"; onActivated: { app.narrowReader = false; search.forceActiveFocus() } }
    Shortcut { sequence: "Ctrl+R"; onActivated: mailbox.refresh() }
    Shortcut { sequence: "Ctrl+W"; onActivated: app.close() }
    Shortcut { sequence: "F1"; onActivated: shortcuts.open() }

    component GlyphButton: AbstractButton {
        id: control
        property string glyph
        property color foreground: app.ink
        property color fill: "transparent"
        property color outline: "transparent"
        property color rollover: app.selection
        property int glyphSize: 17
        property bool iconAfter: false
        property bool elideText: false
        implicitWidth: text.length ? contentItem.implicitWidth + 24 : 38
        implicitHeight: 38
        hoverEnabled: true
        Accessible.name: text
        background: Rectangle {
            radius: 8
            color: control.hovered || control.activeFocus ? control.rollover : control.fill
            border.color: control.activeFocus ? control.foreground : control.outline
            opacity: control.enabled ? 1 : 0.5
        }
        contentItem: RowLayout {
            spacing: 8
            layoutDirection: control.iconAfter ? Qt.RightToLeft : Qt.LeftToRight
            Item { Layout.fillWidth: true }
            Icons {
                visible: control.glyph.length > 0
                name: control.glyph
                ink: control.foreground
                Layout.preferredWidth: control.glyphSize
                Layout.preferredHeight: control.glyphSize
            }
            Text {
                visible: control.text.length > 0
                text: control.text
                Layout.fillWidth: control.elideText
                Layout.minimumWidth: control.elideText ? 0 : implicitWidth
                elide: control.elideText ? Text.ElideRight : Text.ElideNone
                color: control.foreground
                font.pixelSize: 13
                font.weight: Font.DemiBold
                textFormat: Text.PlainText
            }
            Item { Layout.fillWidth: true }
        }
    }

    component ActionIcon: GlyphButton {
        property string hint
        Accessible.name: hint
        ToolTip.visible: hovered && hint.length > 0
        ToolTip.text: hint
        ToolTip.delay: 450
    }

    component Avatar: Rectangle {
        property string label: ""
        property int tone: 0
        readonly property var colors: ["#e9defa", "#ece2f5", "#f6e7d6", "#dcebf8", "#f3e2e9"]
        readonly property var inks: ["#613ba0", "#654288", "#85542a", "#2a5c85", "#883d5a"]
        radius: width / 2
        color: colors[tone % colors.length]
        Text {
            anchors.centerIn: parent
            text: app.initials(parent.label)
            font.pixelSize: Math.round(parent.width * 0.32)
            font.weight: Font.Bold
            color: parent.inks[parent.tone % parent.inks.length]
            textFormat: Text.PlainText
        }
    }

    component NavRow: AbstractButton {
        id: nav
        property string glyph
        property string view
        property int counter: 0
        implicitHeight: 43
        hoverEnabled: true
        Accessible.name: text
        background: Rectangle {
            radius: 8
            color: (app.section === nav.view || (nav.view === "links" && app.section === "linkedMessage")) || nav.hovered || nav.activeFocus ? app.shellActive : "transparent"
            border.color: nav.activeFocus ? app.accent : "transparent"
        }
        contentItem: RowLayout {
            anchors.fill: parent
            anchors.leftMargin: 11
            anchors.rightMargin: 10
            spacing: 12
            Icons {
                name: nav.glyph
                ink: app.section === nav.view ? app.accent : "#c5b5e4"
                Layout.preferredWidth: 17
                Layout.preferredHeight: 17
            }
            Text {
                Layout.fillWidth: true
                text: nav.text
                font.pixelSize: 13
                font.weight: app.section === nav.view ? Font.DemiBold : Font.Medium
                color: app.section === nav.view ? "#ffffff" : "#d9cfee"
                elide: Text.ElideRight
            }
            Rectangle {
                visible: nav.counter > 0
                implicitWidth: count.implicitWidth + 14
                implicitHeight: 22
                radius: 5
                color: app.accent
                Text {
                    id: count
                    anchors.centerIn: parent
                    text: nav.counter
                    color: app.accentText
                    font.pixelSize: 11
                    font.weight: Font.Bold
                }
            }
        }
        onClicked: {
            app.navigate(view)
            navigation.close()
        }
    }

    component Sidebar: Rectangle {
        color: app.shell
        ScrollView {
            id: sidebarScroll
            anchors.fill: parent
            anchors.margins: 15
            clip: true
            contentWidth: availableWidth
            ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
            ColumnLayout {
                width: sidebarScroll.availableWidth
                height: Math.max(implicitHeight, sidebarScroll.availableHeight)
                spacing: 5

                RowLayout {
                    spacing: 10
                    Layout.bottomMargin: 30
                    Layout.topMargin: 8
                    Image {
                        source: "qrc:/gcp-mail.svg"
                        sourceSize: Qt.size(80, 80)
                        Layout.preferredWidth: 45
                        Layout.preferredHeight: 45
                    }
                    Text {
                        text: "GCP-Mail"
                        color: "#f8f2ff"
                        font.pixelSize: 22
                        font.weight: Font.Bold
                        font.letterSpacing: -0.7
                    }
                }
                GlyphButton {
                    text: app.word("compose")
                    glyph: "pencil"
                    foreground: app.accentText
                    fill: app.accent
                    rollover: Qt.lighter(app.accent, 1.08)
                    Layout.fillWidth: true
                    Layout.preferredHeight: 49
                    Layout.bottomMargin: 8
                    onClicked: { navigation.close(); app.composeMessage(false) }
                }
                Button {
                    Layout.fillWidth: true
                    Layout.preferredHeight: 47
                    Layout.bottomMargin: 22
                    hoverEnabled: true
                    leftPadding: 9
                    rightPadding: 9
                    Accessible.name: app.word("openSpaces")
                    ToolTip.visible: hovered
                    ToolTip.text: app.word("openSpaces")
                    background: Rectangle {
                        radius: 9
                        color: parent.hovered ? "#4b3673" : "#302250"
                        border.color: "#57437c"
                    }
                    contentItem: RowLayout {
                        spacing: 7
                        Rectangle {
                            Layout.preferredWidth: 29
                            Layout.preferredHeight: 29
                            radius: 7
                            color: app.shellActive
                            Icons { anchors.centerIn: parent; width: 17; height: 17; name: app.scopeGlyph(); ink: "#ddcef5" }
                        }
                        Text {
                            Layout.fillWidth: true
                            color: "#f1eaff"
                            text: app.scopeName()
                            font.pixelSize: 11
                            font.weight: Font.DemiBold
                            elide: Text.ElideRight
                            textFormat: Text.PlainText
                        }
                        Icons { name: "down"; ink: "#ddcef5"; Layout.preferredWidth: 14; Layout.preferredHeight: 14 }
                    }
                    onClicked: { navigation.close(); scopeDialog.open() }
                }
                Text {
                    text: app.word("workspace")
                    color: "#c3b3e0"
                    font.pixelSize: 10
                    font.weight: Font.Bold
                    font.letterSpacing: 1.4
                    Layout.leftMargin: 10
                    Layout.bottomMargin: 6
                }
                Repeater {
                    model: app.folders.filter(folder => !mailbox.hiddenFolders.includes(folder.name))
                    delegate: NavRow {
                        required property var modelData
                        Layout.fillWidth: true
                        view: modelData.name
                        glyph: modelData.icon
                        text: app.word(view)
                        counter: view === "inbox" ? app.inboxUnread : 0
                    }
                }
                Text {
                    text: app.word("organizer")
                    color: "#c3b3e0"
                    font.pixelSize: 10
                    font.weight: Font.Bold
                    font.letterSpacing: 1.4
                    Layout.leftMargin: 10
                    Layout.topMargin: 23
                    Layout.bottomMargin: 6
                }
                NavRow {
                    Layout.fillWidth: true
                    view: "links"
                    glyph: "neuro"
                    text: app.word("links")
                }
                NavRow {
                    Layout.fillWidth: true
                    view: "scheduled"
                    glyph: "calendar"
                    text: app.word("scheduled")
                }
                NavRow {
                    Layout.fillWidth: true
                    view: "assistant"
                    glyph: "spark"
                    text: app.word("assistant")
                }
                Item { Layout.fillHeight: true; Layout.minimumHeight: 8 }
                GlyphButton {
                    Layout.fillWidth: true
                    text: app.word("settings")
                    glyph: "settings"
                    foreground: "#ddcef5"
                    rollover: app.shellActive
                    onClicked: { navigation.close(); preferences.open() }
                }
            }
        }
    }

    Drawer {
        id: navigation
        width: 254
        height: app.height
        Sidebar { anchors.fill: parent }
    }

    RowLayout {
        anchors.fill: parent
        spacing: 0
        Sidebar {
            visible: !app.narrow
            Layout.preferredWidth: 238
            Layout.fillHeight: true
        }

        ColumnLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: 0

            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: 70
                color: app.paper
                RowLayout {
                    anchors.fill: parent
                    anchors.leftMargin: app.narrow ? 10 : 24
                    anchors.rightMargin: app.narrow ? 10 : 24
                    spacing: 12
                    ActionIcon {
                        visible: app.narrow
                        glyph: app.narrowReader ? "back" : "menu"
                        hint: app.word(app.narrowReader ? "back" : "menu")
                        onClicked: app.narrowReader ? app.narrowReader = false : navigation.open()
                    }
                    Rectangle {
                        Layout.preferredWidth: Math.min(410, parent.width - (app.narrow ? 158 : 235))
                        Layout.minimumWidth: 110
                        Layout.preferredHeight: 42
                        color: app.surface
                        border.color: search.activeFocus ? app.mintInk : app.line
                        radius: 9
                        RowLayout {
                            anchors.fill: parent
                            anchors.leftMargin: 13
                            anchors.rightMargin: 8
                            spacing: 7
                            Icons { name: "search"; ink: app.muted; Layout.preferredWidth: 16; Layout.preferredHeight: 16 }
                            TextField {
                                id: search
                                objectName: "search"
                                Layout.fillWidth: true
                                placeholderText: app.word("search")
                                onAccepted: if (app.section === "links") neuroGraph.selectFirstResult()
                                placeholderTextColor: app.muted
                                color: app.ink
                                font.pixelSize: 13
                                background: null
                                leftPadding: 2
                                rightPadding: 2
                                onTextChanged: if (text.length) app.narrowReader = false
                                Keys.onEscapePressed: clear()
                            }
                            ActionIcon {
                                visible: search.text.length > 0
                                hint: app.word("close")
                                glyph: "close"
                                glyphSize: 13
                                Layout.preferredWidth: 28
                                Layout.preferredHeight: 28
                                onClicked: search.clear()
                            }
                            Rectangle {
                                visible: !app.narrow && !search.text.length
                                implicitWidth: 46
                                implicitHeight: 24
                                radius: 5
                                color: app.paper
                                border.color: app.line
                                Text { anchors.centerIn: parent; text: "Ctrl K"; color: app.muted; font.pixelSize: 10 }
                            }
                        }
                    }
                    Item { Layout.fillWidth: true }
                    Rectangle {
                        visible: mailbox.demo && !app.narrow
                        Layout.preferredHeight: 30
                        Layout.preferredWidth: indicator.implicitWidth + 22
                        color: app.selection
                        radius: 14
                        RowLayout {
                            id: indicator
                            anchors.centerIn: parent
                            spacing: 7
                            Rectangle { width: 6; height: 6; radius: 3; color: app.mintInk }
                            Text { text: app.word("demo"); color: app.mintInk; font.pixelSize: 11; font.weight: Font.DemiBold }
                        }
                    }
                    ActionIcon {
                        visible: app.narrow
                        glyph: "pencil"
                        hint: app.word("compose")
                        onClicked: app.composeMessage(false)
                    }
                    ActionIcon {
                        glyph: "refresh"
                        hint: app.word("refresh")
                        outline: app.line
                        enabled: !mailbox.busy
                        onClicked: mailbox.refresh()
                    }
                }
                Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: app.line }
            }

            SchedulePanel {
                visible: app.section === "scheduled"
                Layout.fillWidth: true
                Layout.fillHeight: true
                api: mailbox
                paletteSource: app
            }
            AssistantPanel {
                id: assistantPage
                visible: app.section === "assistant"
                Layout.fillWidth: true
                Layout.fillHeight: true
                api: mailbox
                paletteSource: app
            }

            NeuroGraph {
                id: neuroGraph
                objectName: "neuroGraph"
                visible: app.section === "links"
                Layout.fillWidth: true
                Layout.fillHeight: true
                nodes: mailbox.neuroNodes
                edges: mailbox.synapses
                targets: mailbox.messages
                query: search.text
                language: mailbox.language
                paper: app.paper
                surface: app.surface
                line: app.line
                ink: app.ink
                muted: app.muted
                accent: app.accent
                selection: app.selection
                dark: app.dark
                onOpenMessage: message => app.openFromGraph(message)
                onConnectNodes: (from, to) => mailbox.connectSynapse(from, to)
                onDisconnectNodes: (from, to) => mailbox.disconnectSynapse(from, to)
            }

            RowLayout {
                visible: !["links", "assistant", "scheduled"].includes(app.section)
                Layout.fillWidth: true
                Layout.fillHeight: true
                spacing: 0

                Rectangle {
                    visible: !app.narrow || !app.narrowReader
                    Layout.preferredWidth: app.narrow ? app.width : Math.max(345, app.width * 0.303)
                    Layout.fillWidth: app.narrow
                    Layout.fillHeight: true
                    color: app.surface

                    ColumnLayout {
                        anchors.fill: parent
                        spacing: 0
                        ColumnLayout {
                            Layout.fillWidth: true
                            Layout.margins: 21
                            Layout.bottomMargin: 14
                            spacing: 10
                            Text {
                                Layout.fillWidth: true
                                text: search.text.trim().length ? app.word("search").replace("…", "") :
                                      app.word(app.section === "linkedMessage" ? "links" : app.section)
                                color: app.ink
                                font.pixelSize: 29
                                font.weight: Font.Bold
                                font.letterSpacing: -1
                                elide: Text.ElideRight
                            }
                            RowLayout {
                                Layout.fillWidth: true
                                Text {
                                    text: app.visibleMessages.length + " " + app.word(app.visibleMessages.length === 1 ? "message" : "messages")
                                    color: app.muted
                                    font.pixelSize: 12
                                }
                                Item { Layout.fillWidth: true }
                                ActionIcon {
                                    glyph: mailbox.groupThreads ? "layers" : "mail"
                                    fill: mailbox.groupThreads ? app.selection : "transparent"
                                    outline: app.line
                                    implicitHeight: 29
                                    hint: app.word("conversationMode") + " · " +
                                          app.word(mailbox.groupThreads ? "conversations" : "individual")
                                    onClicked: mailbox.groupThreads = !mailbox.groupThreads
                                }
                                ActionIcon {
                                    visible: app.tagNames.length > 0
                                    glyph: "tag"
                                    outline: app.line
                                    hint: app.word("filterTags")
                                    implicitHeight: 29
                                    onClicked: tagFilters.open()
                                    Menu {
                                        id: tagFilters
                                        y: parent.height
                                        MenuItem { text: app.word("all"); onTriggered: search.clear() }
                                        Instantiator {
                                            model: app.tagNames
                                            onObjectAdded: (index, item) => tagFilters.insertItem(index + 1, item)
                                            onObjectRemoved: (index, item) => tagFilters.removeItem(item)
                                            delegate: MenuItem {
                                                required property string modelData
                                                text: "#" + modelData
                                                onTriggered: search.text = "tag:" + modelData
                                            }
                                        }
                                    }
                                }
                                GlyphButton {
                                    text: app.word("unread")
                                    glyph: app.onlyUnread ? "check" : "layers"
                                    glyphSize: 13
                                    foreground: app.onlyUnread ? app.mintInk : app.muted
                                    outline: app.line
                                    fill: app.onlyUnread ? app.selection : app.paper
                                    implicitHeight: 29
                                    onClicked: app.onlyUnread = !app.onlyUnread
                                }
                            }
                        }
                        RowLayout {
                            visible: app.section === "inbox" && mailbox.showCategories && !search.text.trim().length
                            Layout.fillWidth: true
                            Layout.leftMargin: 20
                            Layout.rightMargin: 20
                            Layout.bottomMargin: 12
                            spacing: 4
                            Repeater {
                                model: app.tabs
                                delegate: GlyphButton {
                                    required property string modelData
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    implicitWidth: 0
                                    implicitHeight: 34
                                    text: app.word(modelData)
                                    glyph: modelData === "primary" ? "inbox" : modelData === "updates" ? "bell" : "tag"
                                    glyphSize: 13
                                    foreground: app.category === modelData ? app.mintInk : app.muted
                                    fill: app.category === modelData ? app.selection : "transparent"
                                    outline: app.category === modelData ? app.line : "transparent"
                                    onClicked: app.category = modelData
                                }
                            }
                        }
                        Rectangle { Layout.fillWidth: true; height: 1; color: app.line }
                        ListView {
                            id: messageList
                            Layout.fillWidth: true
                            Layout.fillHeight: true
                            clip: true
                            model: app.filtered
                            boundsBehavior: Flickable.StopAtBounds
                            ScrollBar.vertical: ScrollBar {}
                            delegate: AbstractButton {
                                id: row
                                required property var modelData
                                width: ListView.view.width
                                height: 88
                                hoverEnabled: true
                                Accessible.name: modelData.from + ", " + app.subjectOf(modelData)
                                onClicked: app.activate(modelData)
                                background: Rectangle {
                                    color: app.rowSelected(row.modelData) ? app.selection : row.hovered ? app.paper : "transparent"
                                    Rectangle {
                                        height: parent.height - 1; width: 3
                                        color: app.mintInk
                                        visible: app.rowSelected(row.modelData) || row.activeFocus
                                    }
                                    Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: app.line }
                                }
                                contentItem: RowLayout {
                                    anchors.fill: parent
                                    anchors.leftMargin: 21
                                    anchors.rightMargin: 18
                                    spacing: 11
                                    Avatar {
                                        Layout.alignment: Qt.AlignTop
                                        Layout.topMargin: 15
                                        Layout.preferredWidth: 37
                                        Layout.preferredHeight: 37
                                        label: row.modelData.from
                                        tone: row.modelData.tone || 0
                                    }
                                    ColumnLayout {
                                        Layout.fillWidth: true
                                        spacing: 4
                                        RowLayout {
                                            Layout.fillWidth: true
                                            spacing: 6
                                            Text {
                                                Layout.fillWidth: true
                                                text: row.modelData.from
                                                color: app.ink
                                                font.pixelSize: 13
                                                font.weight: Font.Bold
                                                elide: Text.ElideRight
                                                textFormat: Text.PlainText
                                            }
                                            Icons {
                                                visible: !mailbox.demo
                                                name: app.providerGlyph(row.modelData.provider)
                                                ink: app.muted
                                                Layout.preferredWidth: 13
                                                Layout.preferredHeight: 13
                                            }
                                            Rectangle {
                                                visible: (row.modelData.threadIds || []).length > 1
                                                implicitWidth: 19
                                                implicitHeight: 17
                                                radius: 4
                                                color: app.paper
                                                border.color: app.line
                                                Text {
                                                    anchors.centerIn: parent
                                                    text: (row.modelData.threadIds || []).length
                                                    color: app.mintInk
                                                    font.pixelSize: 10
                                                    font.weight: Font.DemiBold
                                                }
                                            }
                                            Text {
                                                text: app.formatDate(row.modelData.date)
                                                color: app.muted
                                                font.pixelSize: 10
                                                textFormat: Text.PlainText
                                            }
                                        }
                                        RowLayout {
                                            Layout.fillWidth: true
                                            Text {
                                                Layout.fillWidth: true
                                                text: app.subjectOf(row.modelData)
                                                color: app.ink
                                                font.pixelSize: 12
                                                font.weight: row.modelData.unread ? Font.DemiBold : Font.Normal
                                                elide: Text.ElideRight
                                                textFormat: Text.PlainText
                                            }
                                            Icons {
                                                visible: !!row.modelData.starred
                                                name: "star"
                                                ink: app.dark ? "#f0c56a" : "#a46515"
                                                Layout.preferredWidth: 13
                                                Layout.preferredHeight: 13
                                            }
                                            Rectangle {
                                                visible: !!row.modelData.unread
                                                color: app.mintInk
                                                radius: 3
                                                implicitWidth: 6
                                                implicitHeight: 6
                                            }
                                        }
                                        Text {
                                            Layout.fillWidth: true
                                            text: row.modelData.preview || ""
                                            color: app.muted
                                            font.pixelSize: 11
                                            elide: Text.ElideRight
                                            textFormat: Text.PlainText
                                        }
                                    }
                                }
                            }
                            Label {
                                anchors.centerIn: parent
                                visible: messageList.count === 0
                                text: app.word("empty")
                                color: app.muted
                            }
                        }
                    }
                }

                Rectangle { visible: !app.narrow; Layout.fillHeight: true; width: 1; color: app.line }
                Rectangle {
                    visible: !app.narrow || app.narrowReader
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    color: app.paper

                    ColumnLayout {
                        anchors.fill: parent
                        spacing: 0
                        visible: app.current !== null

                        Rectangle {
                            Layout.fillWidth: true
                            Layout.preferredHeight: 65
                            color: app.paper
                            RowLayout {
                                anchors.fill: parent
                                anchors.leftMargin: app.narrow ? 12 : 24
                                anchors.rightMargin: app.narrow ? 12 : 24
                                spacing: 6
                                ActionIcon {
                                    glyph: "archive"
                                    hint: app.word(app.current?.folder === "archive" ? "undoArchive" : "archive")
                                    enabled: app.current?.folder !== "sent"
                                    onClicked: if (app.current) mailbox.setMessage(app.current.id, "folder",
                                        app.current.folder === "archive" ? "inbox" : "archive")
                                }
                                ActionIcon {
                                    glyph: "star"
                                    foreground: app.current?.starred ? (app.dark ? "#f0c56a" : "#a46515") : app.ink
                                    hint: app.word(app.current?.starred ? "unfavorite" : "favorite")
                                    onClicked: if (app.current) mailbox.setMessage(app.current.id, "starred", !app.current.starred)
                                }
                                ActionIcon {
                                    id: snoozeButton
                                    glyph: "clock"
                                    hint: app.word("snooze")
                                    enabled: app.current?.folder !== "sent"
                                    onClicked: postpone.open()
                                    Menu {
                                        id: postpone
                                        y: parent.height
                                        MenuItem { text: app.word("hour"); onTriggered: if (app.current) mailbox.snooze(app.current.id, 60) }
                                        MenuItem { text: app.word("later"); onTriggered: if (app.current) mailbox.snooze(app.current.id, 240) }
                                        MenuItem { text: app.word("tomorrow"); onTriggered: if (app.current) mailbox.snooze(app.current.id, 1440) }
                                        MenuItem {
                                            enabled: !!app.current?.snoozed
                                            text: app.word("unsnooze")
                                            onTriggered: if (app.current) mailbox.snooze(app.current.id, 0)
                                        }
                                    }
                                }
                                ActionIcon {
                                    glyph: "neuro"
                                    foreground: app.current?.linked ? app.mintInk : app.ink
                                    hint: app.word(app.current?.linked ? "removeLink" : "addLink")
                                    onClicked: if (app.current) mailbox.setMessage(app.current.id, "linked", !app.current.linked)
                                }
                                ActionIcon {
                                    visible: app.section === "linkedMessage"
                                    glyph: "back"
                                    hint: app.word("backGraph")
                                    onClicked: app.navigate("links")
                                }
                                ActionIcon {
                                    glyph: "spark"
                                    hint: app.word("assistant")
                                    onClicked: assistantActions.open()
                                    Menu {
                                        id: assistantActions
                                        y: parent.height
                                        MenuItem { enabled: false; text: app.word("modelShare") }
                                        MenuItem { text: app.word("summarize"); onTriggered: app.askAboutMessage("summarize") }
                                        MenuItem { text: app.word("extract"); onTriggered: app.askAboutMessage("tasks") }
                                        MenuItem { text: app.word("suggestTags"); onTriggered: app.askAboutMessage("tags") }
                                        MenuSeparator {}
                                        MenuItem {
                                            text: app.word("classify")
                                            onTriggered: if (app.current) mailbox.classifyMessage(app.current.id)
                                        }
                                    }
                                }
                                ActionIcon {
                                    glyph: "more"
                                    hint: app.word("more")
                                    onClicked: messageActions.open()
                                    Menu {
                                        id: messageActions
                                        y: parent.height
                                        MenuItem {
                                            text: app.word(app.current?.unread ? "markRead" : "markUnread")
                                            onTriggered: if (app.current) mailbox.setMessage(app.current.id, "unread", !app.current.unread)
                                        }
                                        MenuItem {
                                            text: app.word("connectSynapse")
                                            onTriggered: app.connectFromReader(app.current)
                                        }
                                        MenuSeparator {}
                                        Instantiator {
                                            model: app.tabs
                                            onObjectAdded: (index, item) => messageActions.insertItem(index + 3, item)
                                            onObjectRemoved: (index, item) => messageActions.removeItem(item)
                                            delegate: MenuItem {
                                                required property string modelData
                                                text: app.word("moveCategory") + " · " + app.word(modelData)
                                                enabled: app.current?.category !== modelData && app.current?.folder !== "sent"
                                                onTriggered: if (app.current) mailbox.setMessage(app.current.id, "category", modelData)
                                            }
                                        }
                                    }
                                }
                                Item { Layout.fillWidth: true }
                                ActionIcon {
                                    visible: !app.narrow
                                    glyph: "up"
                                    hint: app.word("earlier")
                                    enabled: app.filtered.findIndex(m => app.rowSelected(m)) > 0
                                    onClicked: app.activate(app.filtered[app.filtered.findIndex(m => app.rowSelected(m)) - 1])
                                }
                                ActionIcon {
                                    visible: !app.narrow
                                    glyph: "down"
                                    hint: app.word("next")
                                    enabled: app.filtered.findIndex(m => app.rowSelected(m)) < app.filtered.length - 1
                                    onClicked: app.activate(app.filtered[app.filtered.findIndex(m => app.rowSelected(m)) + 1])
                                }
                            }
                            Rectangle { anchors.bottom: parent.bottom; height: 1; width: parent.width; color: app.line }
                        }

                        ScrollView {
                            id: reader
                            Layout.fillWidth: true
                            Layout.fillHeight: true
                            contentWidth: availableWidth
                            clip: true
                            ScrollBar.horizontal.policy: ScrollBar.AlwaysOff

                            ColumnLayout {
                                width: Math.min(parent.width - (app.narrow ? 36 : 70), 670)
                                x: app.narrow ? 18 : 35
                                y: app.narrow ? 21 : 32
                                spacing: 17

                                Label {
                                    Layout.fillWidth: true
                                    text: app.current ? app.subjectOf(app.current) : ""
                                    color: app.ink
                                    font.pixelSize: app.narrow ? 27 : 34
                                    font.weight: Font.Bold
                                    font.letterSpacing: -1.2
                                    wrapMode: Text.Wrap
                                    textFormat: Text.PlainText
                                }
                                Rectangle {
                                    implicitWidth: categoryLabel.implicitWidth + 16
                                    implicitHeight: 25
                                    radius: 5
                                    color: app.selection
                                    Text {
                                        id: categoryLabel
                                        anchors.centerIn: parent
                                        text: app.word(app.current?.category || "primary")
                                        color: app.mintInk
                                        font.pixelSize: 11
                                        font.weight: Font.DemiBold
                                    }
                                }
                                Label {
                                    visible: !mailbox.demo && !!app.current?.accountName
                                    Layout.fillWidth: true
                                    text: app.providerName(app.current?.provider) + " · " + (app.current?.accountName || "")
                                    color: app.muted
                                    font.pixelSize: 11
                                    elide: Text.ElideRight
                                    textFormat: Text.PlainText
                                }
                                Rectangle {
                                    Layout.fillWidth: true
                                    Layout.preferredHeight: 1
                                    color: app.line
                                    Layout.topMargin: 3
                                }
                                RowLayout {
                                    Layout.fillWidth: true
                                    spacing: 11
                                    Avatar {
                                        Layout.preferredWidth: 42
                                        Layout.preferredHeight: 42
                                        label: app.current?.from || ""
                                        tone: app.current?.tone || 0
                                    }
                                    ColumnLayout {
                                        Layout.fillWidth: true
                                        spacing: 3
                                        Text {
                                            Layout.fillWidth: true
                                            text: app.current?.from || ""
                                            color: app.ink
                                            font.pixelSize: 13
                                            font.weight: Font.Bold
                                            elide: Text.ElideRight
                                            textFormat: Text.PlainText
                                        }
                                        Text {
                                            Layout.fillWidth: true
                                            text: app.current?.address || ""
                                            color: app.muted
                                            font.pixelSize: 11
                                            elide: Text.ElideRight
                                            textFormat: Text.PlainText
                                        }
                                    }
                                    Text {
                                        text: app.formatDate(app.current?.date)
                                        color: app.muted
                                        font.pixelSize: 11
                                        textFormat: Text.PlainText
                                    }
                                }
                                Flow {
                                    visible: !!app.current?.tags?.length
                                    Layout.fillWidth: true
                                    spacing: 5
                                    Repeater {
                                        model: app.current?.tags || []
                                        GlyphButton {
                                            required property string modelData
                                            text: "#" + modelData
                                            glyph: "tag"
                                            fill: app.selection
                                            foreground: app.mintInk
                                            implicitHeight: 29
                                            onClicked: {
                                                app.navigate("inbox")
                                                search.text = "tag:" + modelData
                                            }
                                        }
                                    }
                                }
                                TextEdit {
                                    Layout.fillWidth: true
                                    Layout.topMargin: 10
                                    text: app.current?.html || app.current?.body ||
                                          app.word(app.current?.oversized ? "oversized" : "noContent")
                                    color: app.ink
                                    font.pixelSize: app.narrow ? 14 : 15
                                    wrapMode: TextEdit.Wrap
                                    textFormat: app.current?.html ? TextEdit.RichText : TextEdit.PlainText
                                    onLinkActivated: link => Qt.openUrlExternally(link)
                                    readOnly: true
                                    selectByMouse: true
                                    selectionColor: app.mintInk
                                    selectedTextColor: "#ffffff"
                                }
                                ColumnLayout {
                                    visible: mailbox.groupThreads && app.conversation.length > 0
                                    Layout.fillWidth: true
                                    spacing: 5
                                    Label {
                                        text: app.word("conversationContext")
                                        color: app.muted
                                        font.pixelSize: 12
                                        font.weight: Font.DemiBold
                                    }
                                    Repeater {
                                        model: app.conversation
                                        GlyphButton {
                                            required property var modelData
                                            Layout.fillWidth: true
                                            elideText: true
                                            text: modelData.from + " · " + app.subjectOf(modelData)
                                            glyph: "layers"
                                            outline: app.line
                                            onClicked: app.activate(modelData)
                                        }
                                    }
                                }
                                ColumnLayout {
                                    visible: app.related.length > 0
                                    Layout.fillWidth: true
                                    Layout.topMargin: 10
                                    spacing: 5
                                    Label {
                                        text: app.word("nearby")
                                        color: app.muted
                                        font.pixelSize: 12
                                        font.weight: Font.DemiBold
                                    }
                                    Repeater {
                                        model: app.related
                                        GlyphButton {
                                            required property var modelData
                                            Layout.fillWidth: true
                                            elideText: true
                                            text: app.subjectOf(modelData)
                                            glyph: "link"
                                            outline: app.line
                                            onClicked: app.openFromGraph(modelData)
                                        }
                                    }
                                }
                                GlyphButton {
                                    text: app.word("reply")
                                    glyph: "reply"
                                    outline: app.line
                                    Layout.topMargin: 10
                                    Layout.bottomMargin: 35
                                    visible: app.current?.folder !== "sent"
                                    onClicked: app.composeMessage(true)
                                }
                            }
                        }
                    }
                    ColumnLayout {
                        anchors.centerIn: parent
                        visible: !app.current
                        spacing: 12
                        Rectangle {
                            Layout.alignment: Qt.AlignHCenter
                            width: 58; height: 58; radius: 12
                            color: app.selection
                            Icons { anchors.centerIn: parent; name: "mail"; ink: app.mintInk; width: 27; height: 27 }
                        }
                        Label { text: app.word("noSelection"); color: app.muted; font.pixelSize: 14 }
                    }
                }
            }
        }
    }

    component Sheet: Popup {
        property string heading
        parent: Overlay.overlay
        anchors.centerIn: parent
        width: Math.min(app.width - 24, 510)
        modal: true
        padding: 19
        background: Rectangle { color: app.paper; border.color: app.line; radius: 14 }
        Overlay.modal: Rectangle { color: "#88201935" }
    }

    component SheetHeading: RowLayout {
        id: sheetHeading
        property string title
        signal dismissed
        spacing: 8
        Label {
            Layout.fillWidth: true
            text: sheetHeading.title
            color: app.ink
            font.pixelSize: 22
            font.weight: Font.Bold
            wrapMode: Text.Wrap
        }
        ActionIcon {
            glyph: "close"
            hint: app.word("close")
            onClicked: sheetHeading.dismissed()
        }
    }

    Sheet {
        id: composer
        objectName: "composer"
        width: Math.min(app.width - 24, 690)
        height: Math.min(app.height - 32, 535)
        heading: app.word("compose")
        property string feedback: ""
        property var senders: []
        property var replyTo: null
        property string sendKey: ""
        property bool loadingDraft: false
        property bool showingPreview: false
        property bool compactPreview: false
        function loadDraft() {
            loadingDraft = true
            const saved = mailbox.draft(sendKey)
            recipient.text = saved.to || replyTo?.address || ""
            const original = replyTo?.subject || ""
            subjectField.text = saved.subject || (original && !/^re:/i.test(original) ? "Re: " + original : original)
            messageField.text = saved.body || ""
            loadingDraft = false
        }
        function persistDraft() {
            if (!loadingDraft && (mailbox.demo || sendKey))
                mailbox.saveDraft(recipient.text, subjectField.text, messageField.text, sendKey)
        }
        closePolicy: mailbox.busy ? Popup.NoAutoClose : Popup.CloseOnEscape
        Shortcut {
            sequence: "Ctrl+Shift+I"
            enabled: composer.opened && !composer.showingPreview
            onActivated: editSelection.openForSelection()
        }
        onOpened: {
            feedback = ""
            showingPreview = false
            if (recipient.text.length)
                messageField.forceActiveFocus()
            else
                recipient.forceActiveFocus()
        }
        contentItem: ColumnLayout {
            spacing: 5
            SheetHeading {
                Layout.fillWidth: true
                title: composer.heading
                onDismissed: if (!mailbox.busy) composer.close()
            }
            ComboBox {
                visible: !mailbox.demo
                id: senderChoice
                Layout.fillWidth: true
                textRole: "name"
                model: composer.senders
                currentIndex: composer.senders.findIndex(account => account.key === composer.sendKey)
                displayText: app.word("from") + " · " + (model[currentIndex]?.address || app.word("noAccounts"))
                enabled: !mailbox.busy && count > 1
                onActivated: {
                    composer.persistDraft()
                    composer.sendKey = model[currentIndex].key
                    composer.loadDraft()
                }
            }
            TextField {
                id: recipient
                objectName: "recipient"
                Layout.fillWidth: true
                placeholderText: app.word("to")
                inputMethodHints: Qt.ImhEmailCharactersOnly
                readOnly: mailbox.busy
                onTextEdited: composer.persistDraft()
            }
            TextField {
                id: subjectField
                objectName: "subject"
                Layout.fillWidth: true
                placeholderText: app.word("subject")
                maximumLength: 350
                readOnly: mailbox.busy
                onTextEdited: composer.persistDraft()
            }
            RowLayout {
                Layout.fillWidth: true
                spacing: 5
                GlyphButton {
                    text: app.word("edit")
                    glyph: "pencil"
                    fill: !composer.showingPreview ? app.selection : "transparent"
                    outline: !composer.showingPreview ? app.line : "transparent"
                    onClicked: { composer.showingPreview = false; messageField.forceActiveFocus() }
                }
                GlyphButton {
                    text: app.word("preview")
                    glyph: "eye"
                    fill: composer.showingPreview ? app.selection : "transparent"
                    outline: composer.showingPreview ? app.line : "transparent"
                    onClicked: composer.showingPreview = true
                }
                Item { Layout.fillWidth: true }
                ActionIcon {
                    visible: composer.showingPreview && !app.narrow
                    glyph: "mobile"
                    hint: app.word("narrowPreview")
                    fill: composer.compactPreview ? app.selection : "transparent"
                    onClicked: composer.compactPreview = !composer.compactPreview
                }
            }
            Rectangle {
                Layout.fillWidth: true
                Layout.fillHeight: true
                color: app.surface
                border.color: app.line
                radius: 8
                ScrollView {
                    visible: !composer.showingPreview
                    anchors.fill: parent
                    anchors.margins: 4
                    contentWidth: availableWidth
                    clip: true
                    TextArea {
                        id: messageField
                        objectName: "composeBody"
                        textFormat: TextEdit.PlainText
                        wrapMode: TextEdit.Wrap
                        placeholderText: app.word("body")
                        readOnly: mailbox.busy
                        background: null
                        onTextChanged: {
                            if (composer.opened)
                                composer.persistDraft()
                        }
                        Keys.onPressed: event => {
                            const preceding = text.charAt(cursorPosition - 1)
                            if (!mailbox.busy && event.key === Qt.Key_Slash && (!cursorPosition || preceding === "\n"))
                                Qt.callLater(templateMenu.open)
                        }
                    }
                }
                Flickable {
                    id: previewScroll
                    objectName: "previewScroll"
                    visible: composer.showingPreview
                    anchors.fill: parent
                    anchors.margins: 2
                    contentWidth: width
                    contentHeight: Math.max(height, previewText.implicitHeight + 35)
                    clip: true
                    boundsBehavior: Flickable.StopAtBounds
                    ScrollBar.vertical: ScrollBar {}
                    Rectangle {
                        width: Math.min(previewScroll.width, composer.compactPreview ? 360 : 650)
                        x: (previewScroll.width - width) / 2
                        height: Math.max(previewScroll.height, previewText.implicitHeight + 35)
                        color: app.paper
                        Text {
                            id: previewText
                            objectName: "previewText"
                            x: 16
                            y: 15
                            width: parent.width - 32
                            text: composer.showingPreview ? mailbox.preview(messageField.text) : ""
                            textFormat: Text.RichText
                            wrapMode: Text.Wrap
                            color: app.ink
                            font.pixelSize: 15
                        }
                    }
                }
            }
            Label {
                Layout.fillWidth: true
                text: composer.feedback || app.word("slash")
                color: composer.feedback ? app.ink : app.muted
                wrapMode: Text.Wrap
                font.pixelSize: 11
            }
            Flow {
                Layout.fillWidth: true
                spacing: 5
                GlyphButton {
                    visible: !composer.showingPreview && !!messageField.selectedText
                    text: app.word("editSelection")
                    glyph: "spark"
                    fill: app.selection
                    onClicked: editSelection.openForSelection()
                }
                GlyphButton {
                    id: templateButton
                    text: app.word("templates")
                    glyph: "spark"
                    enabled: !mailbox.busy && !composer.showingPreview
                    onClicked: templateMenu.open()
                    Menu {
                        id: templateMenu
                        objectName: "templateMenu"
                        y: -implicitHeight
                        function insertBlock(value) {
                            const end = messageField.cursorPosition
                            const start = messageField.text.charAt(end - 1) === "/" ? end - 1 : end
                            messageField.remove(start, end)
                            const prefix = start > 0 && messageField.text.charAt(start - 1) !== "\n" ? "\n" : ""
                            messageField.insert(start, prefix + value)
                            messageField.forceActiveFocus()
                        }
                        MenuItem { text: app.word("acknowledgement"); onTriggered: templateMenu.insertBlock(app.word("acknowledgementBody")) }
                        MenuItem { text: app.word("followUp"); onTriggered: templateMenu.insertBlock(app.word("followUpBody")) }
                        MenuItem { text: app.word("thanks"); onTriggered: templateMenu.insertBlock(app.word("thanksBody")) }
                        MenuSeparator {}
                        Menu {
                            title: app.word("formatting")
                            MenuItem { text: app.word("headingBlock"); onTriggered: templateMenu.insertBlock("# " + app.word("titleExample") + "\n") }
                            MenuItem { text: app.word("subheadingBlock"); onTriggered: templateMenu.insertBlock("## " + app.word("subtitleExample") + "\n") }
                            MenuItem { text: app.word("bulletBlock"); onTriggered: templateMenu.insertBlock("- " + app.word("itemExample") + "\n") }
                            MenuItem { text: app.word("numberBlock"); onTriggered: templateMenu.insertBlock("1. " + app.word("itemExample") + "\n") }
                            MenuItem { text: app.word("checklistBlock"); onTriggered: templateMenu.insertBlock("- [ ] " + app.word("itemExample") + "\n") }
                            MenuItem { text: app.word("quoteBlock"); onTriggered: templateMenu.insertBlock("> " + app.word("quoteExample") + "\n") }
                            MenuItem { text: app.word("dividerBlock"); onTriggered: templateMenu.insertBlock("---\n") }
                            MenuItem { text: app.word("linkBlock"); onTriggered: templateMenu.insertBlock("[" + app.word("linkExample") + "](https://example.com)") }
                            MenuItem { text: app.word("codeBlock"); onTriggered: templateMenu.insertBlock("```\n\n```\n") }
                            MenuItem { text: app.word("signatureBlock"); onTriggered: templateMenu.insertBlock("---\n**" + app.word("nameExample") + "**") }
                        }
                    }
                }
                ActionIcon {
                    glyph: "calendar"
                    hint: app.word("schedule")
                    enabled: !mailbox.busy && (mailbox.demo || !!composer.sendKey)
                    onClicked: scheduleDialog.start()
                }
                ActionIcon {
                    glyph: "trash"
                    hint: app.word("discard")
                    enabled: !mailbox.busy
                    onClicked: discardDraft.open()
                }
                GlyphButton {
                    text: app.word(mailbox.busy ? "sending" : mailbox.demo ? "demoSend" : "send")
                    glyph: "send"
                    fill: app.accent
                    foreground: app.accentText
                    rollover: Qt.lighter(app.accent, 1.08)
                    enabled: !mailbox.busy && (mailbox.demo || !!composer.sendKey)
                    onClicked: mailbox.send(recipient.text, subjectField.text, messageField.text, composer.sendKey,
                                           composer.replyTo?.messageId || "", composer.replyTo?.conversation || "")
                }
            }
        }
    }

    Sheet {
        id: scheduleDialog
        property string feedback: ""
        function start() {
            segmentChoice.currentIndex = 0
            scheduledRecipients.text = recipient.text
            plannedTime.text = Qt.formatDateTime(new Date(Date.now() + 3600000), "yyyy-MM-dd HH:mm")
            feedback = ""
            open()
        }
        contentItem: ColumnLayout {
            spacing: 9
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("schedule")
                onDismissed: scheduleDialog.close()
            }
            TextField {
                id: plannedTime
                Layout.fillWidth: true
                placeholderText: app.word("scheduleAt")
                maximumLength: 16
            }
            ComboBox {
                id: segmentChoice
                Layout.fillWidth: true
                model: [app.word("noSegment"), ...mailbox.segments.map(item => item.name)]
            }
            ScrollView {
                Layout.fillWidth: true
                Layout.preferredHeight: 95
                clip: true
                TextArea {
                    id: scheduledRecipients
                    placeholderText: app.word("recipients")
                    wrapMode: TextEdit.Wrap
                    textFormat: TextEdit.PlainText
                }
            }
            Label {
                Layout.fillWidth: true
                text: scheduleDialog.feedback || app.word("scheduleNote")
                wrapMode: Text.Wrap
                color: app.muted
            }
            GlyphButton {
                text: app.word("schedule")
                glyph: "calendar"
                fill: app.accent
                foreground: app.accentText
                rollover: Qt.lighter(app.accent, 1.08)
                onClicked: {
                    const segment = mailbox.segments[segmentChoice.currentIndex - 1]?.id || ""
                    if (mailbox.scheduleMail(scheduledRecipients.text, segment, subjectField.text,
                                            messageField.text, plannedTime.text, composer.sendKey)) {
                        scheduleDialog.close()
                        composer.close()
                        app.navigate("scheduled")
                    }
                }
            }
        }
    }

    Sheet {
        id: editSelection
        height: Math.min(app.height - 28, implicitHeight)
        property string original: ""
        property string snapshot: ""
        property int start: 0
        property int end: 0
        property string revision: ""
        property string error: ""
        closePolicy: mailbox.assistantBusy ? Popup.NoAutoClose : Popup.CloseOnEscape
        function openForSelection() {
            if (!messageField.selectedText) {
                composer.feedback = app.word("editPick")
                return
            }
            snapshot = messageField.text
            original = messageField.selectedText
            start = messageField.selectionStart
            end = messageField.selectionEnd
            revision = ""
            error = ""
            operation.currentIndex = 0
            toneChoice.currentIndex = 0
            depthChoice.currentIndex = 0
            extra.clear()
            open()
        }
        contentItem: ScrollView {
            implicitHeight: editorFields.implicitHeight
            contentWidth: availableWidth
            clip: true
            ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
            ColumnLayout {
                id: editorFields
                width: editSelection.availableWidth
                spacing: 7
                SheetHeading {
                    Layout.fillWidth: true
                    title: app.word("editSelection")
                    onDismissed: if (!mailbox.assistantBusy) editSelection.close()
                }
                Label { text: app.word("editAction"); color: app.muted }
                ComboBox {
                    id: operation
                    Layout.fillWidth: true
                    model: ["rewrite", "grammar", "combinedEdit", "translate"].map(key => app.word(key))
                }
                Label { text: app.word("tone"); color: app.muted; visible: toneChoice.visible }
                ComboBox {
                    id: toneChoice
                    Layout.fillWidth: true
                    visible: operation.currentIndex !== 1
                    model: ["keepTone", "formal", "warm", "direct"].map(key => app.word(key))
                }
                Label { text: app.word("depth"); color: app.muted; visible: depthChoice.visible }
                ComboBox {
                    id: depthChoice
                    Layout.fillWidth: true
                    visible: operation.currentIndex !== 1
                    model: ["preserve", "simplify", "expand"].map(key => app.word(key))
                }
                TextField {
                    id: extra
                    Layout.fillWidth: true
                    visible: operation.currentIndex !== 1
                    placeholderText: app.word("editInstructions")
                }
                Label {
                    Layout.fillWidth: true
                    text: mailbox.assistantBusy ? app.word("assistantWaiting") :
                          editSelection.error || app.word("modelShare")
                    color: app.muted
                    wrapMode: Text.Wrap
                }
                TextArea {
                    visible: !!editSelection.revision
                    Layout.fillWidth: true
                    Layout.preferredHeight: Math.min(180, implicitHeight)
                    text: editSelection.revision
                    textFormat: TextEdit.PlainText
                    color: app.ink
                    wrapMode: TextEdit.Wrap
                    readOnly: true
                    selectByMouse: true
                }
                Flow {
                    Layout.fillWidth: true
                    spacing: 4
                    GlyphButton {
                        text: app.word("generateRevision")
                        glyph: "spark"
                        outline: app.line
                        enabled: !mailbox.assistantBusy
                        onClicked: {
                            editSelection.error = ""
                            editSelection.revision = ""
                            const action = operation.currentIndex
                            const instructions = [
                                "Rewrite for fluency without changing facts.",
                                "Fix only grammar, spelling and punctuation. Preserve every choice of wording and tone where grammatical.",
                                "Rewrite for flow and then correct grammar and spelling.",
                                "Translate to the requested language."
                            ][action]
                            const tone = ["Preserve the original tone.", "Use a formal tone.",
                                          "Use a warm tone.", "Use a direct tone."][toneChoice.currentIndex]
                            const detail = ["Keep the level of detail.", "Make it concise and easy to read.",
                                            "Expand the existing explanation without inventing facts."][depthChoice.currentIndex]
                            mailbox.askAssistant("edit", instructions +
                                (action === 1 ? "" : " " + tone + " " + detail + " " + extra.text), editSelection.original)
                        }
                    }
                    GlyphButton {
                        visible: !!editSelection.revision
                        text: app.word("replaceSelection")
                        glyph: "check"
                        fill: app.accent
                        foreground: app.accentText
                        rollover: Qt.lighter(app.accent, 1.08)
                        onClicked: {
                            if (messageField.text !== editSelection.snapshot) {
                                editSelection.error = app.word("staleSelection")
                                return
                            }
                            messageField.remove(editSelection.start, editSelection.end)
                            messageField.insert(editSelection.start, editSelection.revision)
                            editSelection.close()
                            messageField.forceActiveFocus()
                        }
                    }
                }
            }
        }
    }

    Sheet {
        id: discardDraft
        contentItem: ColumnLayout {
            spacing: 12
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("discardPrompt")
                onDismissed: discardDraft.close()
            }
            GlyphButton {
                text: app.word("discard")
                glyph: "trash"
                outline: app.line
                onClicked: {
                    recipient.clear()
                    subjectField.clear()
                    messageField.clear()
                    mailbox.saveDraft("", "", "", composer.sendKey)
                    discardDraft.close()
                    composer.close()
                }
            }
        }
    }

    Sheet {
        id: scopeDialog
        objectName: "scopeDialog"
        height: Math.min(app.height - 26, implicitHeight)
        readonly property var providerKeys: [...new Set(mailbox.accounts.map(account => account.provider))]
        contentItem: ScrollView {
            implicitHeight: scopes.implicitHeight
            clip: true
            contentWidth: availableWidth
            ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
            ColumnLayout {
                id: scopes
                width: scopeDialog.availableWidth
                spacing: 8
                SheetHeading {
                    Layout.fillWidth: true
                    title: app.word("openSpaces")
                    onDismissed: scopeDialog.close()
                }
                GlyphButton {
                    Layout.fillWidth: true
                    glyph: "layers"
                    text: app.word(mailbox.demo ? "displayName" : "allAccounts")
                    fill: mailbox.view === "all" ? app.selection : app.surface
                    outline: app.line
                    onClicked: app.openScope("all")
                }
                Label {
                    visible: scopeDialog.providerKeys.length > 0
                    text: app.word("providers")
                    color: app.muted
                    Layout.topMargin: 5
                }
                Flow {
                    visible: scopeDialog.providerKeys.length > 0
                    Layout.fillWidth: true
                    spacing: 5
                    Repeater {
                        model: scopeDialog.providerKeys
                        GlyphButton {
                            required property string modelData
                            glyph: app.providerGlyph(modelData)
                            text: app.providerName(modelData)
                            fill: mailbox.view === "provider:" + modelData ? app.selection : app.surface
                            outline: app.line
                            onClicked: app.openScope("provider:" + modelData)
                        }
                    }
                }
                Label {
                    visible: mailbox.accounts.length > 0
                    text: app.word("accounts")
                    color: app.muted
                    Layout.topMargin: 5
                }
                Repeater {
                    model: mailbox.accounts
                    RowLayout {
                        id: accountRow
                        required property var modelData
                        Layout.fillWidth: true
                        GlyphButton {
                            Layout.fillWidth: true
                            glyph: app.providerGlyph(accountRow.modelData.provider)
                            text: accountRow.modelData.name
                            elideText: true
                            fill: mailbox.view === accountRow.modelData.key ? app.selection : app.surface
                            outline: app.line
                            onClicked: app.openScope(accountRow.modelData.key)
                        }
                        ActionIcon {
                            glyph: "close"
                            hint: app.word("disconnect")
                            enabled: !mailbox.busy
                            onClicked: {
                                disconnectDialog.account = accountRow.modelData
                                disconnectDialog.open()
                            }
                        }
                    }
                }
                Label {
                    text: app.word("spaces")
                    color: app.muted
                    Layout.topMargin: 5
                }
                Repeater {
                    model: mailbox.workspaces
                    RowLayout {
                        id: spaceRow
                        required property var modelData
                        Layout.fillWidth: true
                        GlyphButton {
                            Layout.fillWidth: true
                            glyph: "spaces"
                            text: spaceRow.modelData.name
                            elideText: true
                            fill: mailbox.view === spaceRow.modelData.key ? app.selection : app.surface
                            outline: app.line
                            onClicked: app.openScope(spaceRow.modelData.key)
                        }
                        ActionIcon {
                            glyph: "pencil"
                            hint: app.word("editWorkspace")
                            onClicked: workspaceEdit.edit(spaceRow.modelData)
                        }
                    }
                }
                Flow {
                    Layout.fillWidth: true
                    Layout.topMargin: 8
                    spacing: 6
                    GlyphButton {
                        text: app.word("addAccount")
                        glyph: "plus"
                        fill: app.accent
                        foreground: app.accentText
                        rollover: Qt.lighter(app.accent, 1.08)
                        enabled: !mailbox.busy
                        onClicked: { scopeDialog.close(); accountDialog.open() }
                    }
                    GlyphButton {
                        text: app.word("newWorkspace")
                        glyph: "spaces"
                        outline: app.line
                        enabled: mailbox.accounts.length > 0
                        onClicked: workspaceEdit.edit(null)
                    }
                }
            }
        }
    }

    Sheet {
        id: workspaceEdit
        height: Math.min(app.height - 28, implicitHeight)
        property string entryKey: ""
        property var included: []
        property string error: ""
        function edit(space) {
            entryKey = space?.key || ""
            workspaceName.text = space?.name || ""
            included = space?.accounts ? Array.from(space.accounts) : []
            error = ""
            open()
        }
        contentItem: ScrollView {
            clip: true
            contentWidth: availableWidth
            implicitHeight: workspaceFields.implicitHeight
            ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
            ColumnLayout {
                id: workspaceFields
                width: workspaceEdit.availableWidth
                spacing: 9
                SheetHeading {
                    Layout.fillWidth: true
                    title: app.word(workspaceEdit.entryKey ? "editWorkspace" : "newWorkspace")
                    onDismissed: workspaceEdit.close()
                }
                TextField {
                    id: workspaceName
                    objectName: "workspaceName"
                    Layout.fillWidth: true
                    placeholderText: app.word("workspaceName")
                    maximumLength: 65
                    onTextEdited: workspaceEdit.error = ""
                }
                Label { text: app.word("accounts"); color: app.muted }
                Repeater {
                    model: mailbox.accounts
                    CheckBox {
                        required property var modelData
                        Layout.fillWidth: true
                        text: modelData.name
                        checked: workspaceEdit.included.indexOf(modelData.key) !== -1
                        onToggled: {
                            const key = modelData.key
                            workspaceEdit.included = checked ? [...workspaceEdit.included, key] :
                                workspaceEdit.included.filter(item => item !== key)
                            workspaceEdit.error = ""
                        }
                    }
                }
                Label {
                    Layout.fillWidth: true
                    visible: !mailbox.accounts.length || !!workspaceEdit.error
                    text: workspaceEdit.error || app.word("noAccounts")
                    color: app.muted
                    wrapMode: Text.Wrap
                }
                Flow {
                    Layout.fillWidth: true
                    spacing: 7
                    GlyphButton {
                        text: app.word("saveWorkspace")
                        glyph: "check"
                        fill: app.accent
                        foreground: app.accentText
                        rollover: Qt.lighter(app.accent, 1.08)
                        onClicked: {
                            if (!workspaceName.text.trim() || !workspaceEdit.included.length) {
                                workspaceEdit.error = app.word("workspaceInvalid")
                                return
                            }
                            mailbox.saveWorkspace(workspaceEdit.entryKey, workspaceName.text, workspaceEdit.included)
                            workspaceEdit.close()
                            scopeDialog.close()
                            app.navigate("inbox")
                        }
                    }
                    GlyphButton {
                        visible: !!workspaceEdit.entryKey
                        text: app.word("removeWorkspace")
                        glyph: "trash"
                        outline: app.line
                        onClicked: deleteSpace.open()
                    }
                }
            }
        }
    }

    Sheet {
        id: deleteSpace
        contentItem: ColumnLayout {
            spacing: 10
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("removeWorkspaceQuestion")
                onDismissed: deleteSpace.close()
            }
            GlyphButton {
                text: app.word("removeWorkspace")
                glyph: "trash"
                outline: app.line
                onClicked: {
                    mailbox.deleteWorkspace(workspaceEdit.entryKey)
                    deleteSpace.close()
                    workspaceEdit.close()
                }
            }
        }
    }

    Sheet {
        id: disconnectDialog
        property var account: null
        contentItem: ColumnLayout {
            spacing: 10
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("disconnectQuestion")
                onDismissed: disconnectDialog.close()
            }
            Label {
                Layout.fillWidth: true
                text: disconnectDialog.account?.address || ""
                textFormat: Text.PlainText
                color: app.muted
                elide: Text.ElideRight
            }
            GlyphButton {
                text: app.word("disconnect")
                glyph: "close"
                outline: app.line
                onClicked: {
                    if (disconnectDialog.account)
                        mailbox.disconnectAccount(disconnectDialog.account.key)
                    disconnectDialog.close()
                }
            }
        }
    }

    Sheet {
        id: accountDialog
        height: Math.min(app.height - 24, implicitHeight)
        heading: app.word("addAccount")
        closePolicy: mailbox.busy ? Popup.NoAutoClose : Popup.CloseOnEscape
        property string feedback: ""
        function applyPreset() {
            const name = provider.model[provider.currentIndex].value
            const preset = mailbox.preset(name)
            incoming.text = (protocol.currentIndex === 0 ? preset.incoming : preset.popHost) || ""
            outgoing.text = preset.outgoing || ""
            incomingPort.text = protocol.currentIndex === 0 ? "993" : "995"
        }
        onOpened: { feedback = ""; addressField.forceActiveFocus() }
        onClosed: passwordField.clear()
        contentItem: ScrollView {
            implicitHeight: accountFields.implicitHeight
            clip: true
            contentWidth: availableWidth
            ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
            ColumnLayout {
                id: accountFields
                width: accountDialog.availableWidth
                spacing: 6
                SheetHeading {
                    Layout.fillWidth: true
                    title: accountDialog.heading
                    onDismissed: if (!mailbox.busy) accountDialog.close()
                }
                ComboBox {
                    id: provider
                    Layout.fillWidth: true
                    textRole: "label"
                    model: [
                        {value: "gmail", label: "Gmail"}, {value: "yahoo", label: "Yahoo"},
                        {value: "other", label: app.word("server")}, {value: "microsoft", label: "Microsoft Outlook"}
                    ]
                    onActivated: accountDialog.applyPreset()
                }
                Label {
                    Layout.fillWidth: true
                    text: app.word(provider.currentIndex === 3 ? "microsoftHelp" : "accountHelp")
                    wrapMode: Text.Wrap
                    color: app.muted
                    font.pixelSize: 12
                }
                ColumnLayout {
                    visible: provider.currentIndex !== 3
                    Layout.fillWidth: true
                    spacing: 4
                    TextField {
                        id: nickname
                        Layout.fillWidth: true
                        placeholderText: app.word("accountName")
                        maximumLength: 60
                    }
                    TextField {
                        id: addressField
                        Layout.fillWidth: true
                        placeholderText: app.word("email")
                        inputMethodHints: Qt.ImhEmailCharactersOnly
                    }
                    TextField {
                        id: passwordField
                        Layout.fillWidth: true
                        placeholderText: app.word("secret")
                        echoMode: TextInput.Password
                    }
                    ComboBox {
                        id: protocol
                        Layout.fillWidth: true
                        model: ["IMAP · TLS", "POP3 · TLS"]
                        onActivated: accountDialog.applyPreset()
                    }
                    RowLayout {
                        Layout.fillWidth: true
                        TextField { id: incoming; Layout.fillWidth: true; placeholderText: app.word("receiveServer"); text: "imap.gmail.com" }
                        TextField {
                            id: incomingPort
                            Layout.preferredWidth: 70
                            placeholderText: app.word("port")
                            inputMethodHints: Qt.ImhDigitsOnly
                            text: "993"
                        }
                    }
                    RowLayout {
                        Layout.fillWidth: true
                        TextField { id: outgoing; Layout.fillWidth: true; placeholderText: app.word("sendServer"); text: "smtp.gmail.com" }
                        TextField {
                            id: outgoingPort
                            Layout.preferredWidth: 70
                            placeholderText: app.word("port")
                            inputMethodHints: Qt.ImhDigitsOnly
                            text: "465"
                        }
                    }
                    CheckBox {
                        id: startTls
                        text: "SMTP STARTTLS"
                        onToggled: outgoingPort.text = checked ? "587" : "465"
                    }
                }
                Label {
                    Layout.fillWidth: true
                    visible: !!accountDialog.feedback
                    text: accountDialog.feedback
                    wrapMode: Text.Wrap
                    color: app.ink
                }
                Flow {
                    Layout.fillWidth: true
                    spacing: 8
                    GlyphButton {
                        visible: provider.currentIndex !== 3
                        text: app.word(mailbox.busy ? "connecting" : "addAccount")
                        glyph: "plus"
                        enabled: !mailbox.busy
                        fill: app.accent
                        foreground: app.accentText
                        rollover: Qt.lighter(app.accent, 1.08)
                        onClicked: {
                            accountDialog.feedback = ""
                            mailbox.connectAccount({
                                address: addressField.text, secret: passwordField.text,
                                name: nickname.text, provider: provider.model[provider.currentIndex].value,
                                incoming: incoming.text, outgoing: outgoing.text,
                                incomingPort: Number(incomingPort.text), outgoingPort: Number(outgoingPort.text),
                                pop: protocol.currentIndex === 1, startTls: startTls.checked
                            })
                        }
                    }
                    GlyphButton {
                        text: app.word("backDemo")
                        visible: mailbox.demo
                        enabled: !mailbox.busy
                        onClicked: mailbox.useDemo()
                    }
                }
            }
        }
    }

    Sheet {
        id: onboarding
        objectName: "onboarding"
        width: Math.min(app.width - 24, 610)
        height: Math.min(app.height - 24, 525)
        property int step: 0
        closePolicy: Popup.CloseOnEscape
        function finish(connectNow) {
            mailbox.completeOnboarding()
            close()
            if (connectNow)
                accountDialog.open()
        }
        contentItem: ColumnLayout {
            spacing: 10
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("onboarding")
                onDismissed: onboarding.finish(false)
            }
            RowLayout {
                Layout.fillWidth: true
                spacing: 6
                Repeater {
                    model: ["setupAppearance", "setupOrganization", "setupAccounts"]
                    delegate: Rectangle {
                        required property int index
                        required property string modelData
                        Layout.fillWidth: true
                        Layout.preferredWidth: 1
                        height: 35
                        radius: 7
                        color: index === onboarding.step ? app.selection : app.surface
                        border.color: app.line
                        Label {
                            anchors.fill: parent
                            anchors.margins: 4
                            text: app.word(parent.modelData)
                            horizontalAlignment: Text.AlignHCenter
                            verticalAlignment: Text.AlignVCenter
                            elide: Text.ElideRight
                            font.pixelSize: 11
                            font.weight: parent.index === onboarding.step ? Font.Bold : Font.Medium
                            color: parent.index === onboarding.step ? app.mintInk : app.muted
                        }
                    }
                }
            }
            StackLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                currentIndex: onboarding.step
                ColumnLayout {
                    spacing: 8
                    Image { source: "qrc:/gcp-mail.svg"; Layout.preferredWidth: 57; Layout.preferredHeight: 57 }
                    Label {
                        Layout.fillWidth: true
                        text: app.word("welcome")
                        color: app.ink
                        wrapMode: Text.Wrap
                        font.pixelSize: 25
                        font.weight: Font.Bold
                    }
                    Label { text: app.word("theme"); color: app.muted }
                    ComboBox {
                        Layout.fillWidth: true
                        model: app.themeOptions.map(key => app.word(key))
                        currentIndex: app.themeOptions.indexOf(mailbox.theme)
                        onActivated: mailbox.theme = app.themeOptions[currentIndex]
                    }
                    Label { text: app.word("language"); color: app.muted }
                    ComboBox {
                        Layout.fillWidth: true
                        model: ["Português (Brasil)", "English", "Español"]
                        currentIndex: app.languageOptions.indexOf(mailbox.language)
                        onActivated: mailbox.language = app.languageOptions[currentIndex]
                    }
                    Item { Layout.fillHeight: true }
                }
                ColumnLayout {
                    spacing: 5
                    ComboBox {
                        Layout.fillWidth: true
                        model: [app.word("conversations"), app.word("individual")]
                        currentIndex: mailbox.groupThreads ? 0 : 1
                        onActivated: mailbox.groupThreads = currentIndex === 0
                    }
                    CheckBox {
                        text: app.word("showCategories")
                        checked: mailbox.showCategories
                        onToggled: mailbox.showCategories = checked
                    }
                    Label { text: app.word("visibleMailboxes"); color: app.muted }
                    Flow {
                        Layout.fillWidth: true
                        spacing: 4
                        Repeater {
                            model: app.optionalFolders
                            CheckBox {
                                required property string modelData
                                text: app.word(modelData)
                                checked: !mailbox.hiddenFolders.includes(modelData)
                                onToggled: mailbox.setFolderVisible(modelData, checked)
                            }
                        }
                    }
                    Item { Layout.fillHeight: true }
                }
                ColumnLayout {
                    spacing: 8
                    GlyphButton {
                        text: app.word("addAccount")
                        glyph: "plus"
                        fill: app.accent
                        foreground: app.accentText
                        Layout.fillWidth: true
                        onClicked: onboarding.finish(true)
                    }
                    GlyphButton {
                        text: app.word("startDemo")
                        glyph: "inbox"
                        outline: app.line
                        Layout.fillWidth: true
                        onClicked: onboarding.finish(false)
                    }
                    Label {
                        Layout.fillWidth: true
                        text: app.word("setupHelp")
                        color: app.muted
                        wrapMode: Text.Wrap
                    }
                    Item { Layout.fillHeight: true }
                }
            }
            RowLayout {
                Layout.fillWidth: true
                GlyphButton {
                    visible: onboarding.step > 0
                    text: app.word("back")
                    glyph: "back"
                    outline: app.line
                    onClicked: --onboarding.step
                }
                Item { Layout.fillWidth: true }
                GlyphButton {
                    visible: onboarding.step < 2
                    text: app.word("continue")
                    glyph: "check"
                    iconAfter: true
                    fill: app.accent
                    foreground: app.accentText
                    onClicked: ++onboarding.step
                }
            }
        }
    }

    Sheet {
        id: preferences
        contentItem: ColumnLayout {
            spacing: 10
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("settings")
                onDismissed: preferences.close()
            }
            Label { text: app.word("theme"); color: app.muted }
            ComboBox {
                Layout.fillWidth: true
                property var styles: ["brand", "auto", "light", "dark", "retro"]
                model: styles.map(style => app.word(style))
                currentIndex: styles.indexOf(mailbox.theme)
                onActivated: mailbox.theme = styles[currentIndex]
            }
            Label { text: app.word("language"); color: app.muted }
            ComboBox {
                Layout.fillWidth: true
                property var languages: ["pt", "en", "es"]
                model: ["Português (Brasil)", "English", "Español"]
                currentIndex: languages.indexOf(mailbox.language)
                onActivated: mailbox.language = languages[currentIndex]
            }
            Flow {
                Layout.fillWidth: true
                spacing: 6
                GlyphButton { text: app.word("shortcut"); glyph: "settings"; onClicked: shortcuts.open() }
                GlyphButton { text: app.word("about"); glyph: "mail"; onClicked: about.open() }
                GlyphButton {
                    text: app.word("onboarding")
                    glyph: "layers"
                    onClicked: { preferences.close(); onboarding.step = 0; onboarding.open() }
                }
            }
        }
    }

    Sheet {
        id: shortcuts
        contentItem: ColumnLayout {
            spacing: 9
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("shortcut")
                onDismissed: shortcuts.close()
            }
            Repeater {
                model: [
                    ["Ctrl+N", app.word("compose")], ["Ctrl+K", app.word("search")],
                    ["Ctrl+R", app.word("refresh")], ["Ctrl+W", app.word("exit")],
                    ["/", app.word("templates")], ["F1", app.word("shortcut")]
                ]
                RowLayout {
                    required property var modelData
                    Layout.fillWidth: true
                    Label { Layout.fillWidth: true; text: modelData[1]; color: app.ink }
                    Label { text: modelData[0]; color: app.muted; font.family: "monospace" }
                }
            }
        }
    }

    Sheet {
        id: about
        contentItem: ColumnLayout {
            spacing: 12
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("about")
                onDismissed: about.close()
            }
            Image {
                source: "qrc:/gcp-mail.svg"
                Layout.preferredWidth: 72
                Layout.preferredHeight: 72
            }
            Label {
                text: "GCP-Mail 0.1.0"
                font.pixelSize: 18
                font.weight: Font.Bold
                color: app.ink
            }
            GlyphButton {
                text: "Bruno Albertini | Gestão Cultural Pro"
                glyph: "link"
                onClicked: mailbox.openLink("studio")
            }
            Flow {
                Layout.fillWidth: true
                spacing: 5
                GlyphButton { text: app.word("version"); glyph: "archive"; onClicked: mailbox.openLink("releases") }
                GlyphButton { text: app.word("support"); glyph: "link"; onClicked: mailbox.openLink("stripe") }
                GlyphButton { text: app.word("pix"); glyph: "spark"; onClicked: pix.open() }
            }
        }
    }

    Sheet {
        id: pix
        onClosed: pixCopy.text = app.word("copyPix")
        contentItem: ColumnLayout {
            spacing: 10
            SheetHeading {
                Layout.fillWidth: true
                title: app.word("pix")
                onDismissed: pix.close()
            }
            Image {
                source: "qrc:/pix.svg"
                Layout.alignment: Qt.AlignHCenter
                Layout.preferredWidth: 228
                Layout.preferredHeight: 228
                sourceSize.width: 228
                sourceSize.height: 228
                smooth: false
            }
            TextEdit {
                id: pixPayload
                visible: false
                readOnly: true
                text: "00020126850014br.gov.bcb.pix0136e474b71b-7491-4eac-992f-632652e5a4eb0223DEV GESTAO CULTURAL PRO5204000053039865802BR5915BRUNO ALBERTINI6006BRASIL62200516ChromeExtensions63042B27"
            }
            GlyphButton {
                id: pixCopy
                Layout.alignment: Qt.AlignHCenter
                text: app.word("copyPix")
                glyph: "link"
                onClicked: { pixPayload.selectAll(); pixPayload.copy(); text = app.word("copied") }
            }
        }
    }

    Popup {
        id: toast
        parent: Overlay.overlay
        x: (parent.width - width) / 2
        y: parent.height - height - 18
        width: Math.min(app.width - 30, toastText.implicitWidth + 36)
        padding: 12
        closePolicy: Popup.CloseOnPressOutside
        background: Rectangle { color: app.shell; border.color: app.shellActive; radius: 9 }
        contentItem: Label { id: toastText; color: "#f8f2ff"; wrapMode: Text.Wrap }
        Timer { id: toastTimeout; interval: 4400; onTriggered: toast.close() }
    }
}
