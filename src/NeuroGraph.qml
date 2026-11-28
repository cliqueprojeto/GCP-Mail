import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Shapes

Item {
    id: graph
    property var nodes: []
    property var edges: []
    property var targets: []
    property string query: ""
    property string selected: ""
    property string origin: ""
    property string language: "pt"
    property color paper: "#fff"
    property color surface: "#f8f6fc"
    property color line: "#e9e3f3"
    property color ink: "#241b38"
    property color muted: "#655a79"
    property color accent: "#5e3feb"
    property color selection: "#eee8ff"
    property bool dark: false
    property real zoom: 1.0
    property point pan: Qt.point(0, 0)
    property point pointer: Qt.point(0, 0)
    property var positions: ({})
    property var overrides: ({})
    property bool autoFit: true
    property string layoutSignature: ""
    readonly property var byId: {
        const entries = {}
        for (const node of nodes)
            entries[node.id] = node
        return entries
    }
    readonly property var adjacency: buildAdjacency()
    readonly property var neighbors: edges.filter(edge => edge.from === selected || edge.to === selected)
    readonly property var found: nodes.filter(message => matches(message, query))
    readonly property bool compact: width < 765
    signal openMessage(var message)
    signal connectNodes(string from, string to)
    signal disconnectNodes(string from, string to)

    Words { id: words; language: graph.language }
    function t(key) { return words.get(key) }
    function subject(message) { return message?.subject || t("noSubject") }
    function matches(message, input) {
        const term = input.trim().toLocaleLowerCase()
        return !term || [message.subject, message.from, message.address, message.accountName]
            .join(" ").toLocaleLowerCase().includes(term)
    }
    function buildAdjacency() {
        const neighbors = {}
        for (const node of nodes)
            neighbors[node.id] = []
        for (const edge of edges) {
            if (neighbors[edge.from] && neighbors[edge.to]) {
                neighbors[edge.from].push(edge.to)
                neighbors[edge.to].push(edge.from)
            }
        }
        return neighbors
    }
    function arrange(force) {
        const signature = nodes.map(node => node.id).join("|") + "//" +
            edges.map(edge => edge.from + ">" + edge.to).join("|")
        if (!force && layoutSignature === signature)
            return
        layoutSignature = signature
        const remaining = new Set(nodes.map(node => node.id))
        const coordinates = {}
        const preferred = [...remaining].sort((a, b) => adjacency[b].length - adjacency[a].length)
        let nextX = 0
        for (const root of preferred) {
            if (!remaining.delete(root))
                continue
            const levels = [[root]]
            for (let depth = 0; depth < levels.length; ++depth) {
                const children = []
                for (const key of levels[depth]) {
                    for (const neighbor of adjacency[key]) {
                        if (remaining.delete(neighbor))
                            children.push(neighbor)
                    }
                }
                if (children.length)
                    levels.push(children)
            }
            const bases = levels.map((group, depth) => depth === 0 ? 0 :
                Math.max(depth * 150, group.length * 33))
            const extent = Math.max.apply(null, bases)
            const center = nextX + extent
            coordinates[root] = Qt.point(center, 0)
            for (let depth = 1; depth < levels.length; ++depth) {
                const ring = levels[depth]
                const radius = bases[depth]
                const offset = depth * 0.67 - Math.PI / 2
                for (let index = 0; index < ring.length; ++index) {
                    const angle = offset + index * 2 * Math.PI / ring.length
                    coordinates[ring[index]] = Qt.point(center + radius * Math.cos(angle), radius * Math.sin(angle))
                }
            }
            nextX += extent * 2 + 192
        }
        positions = coordinates
        if (!byId[selected] && preferred.length)
            selected = preferred[0]
        if (origin && !byId[origin])
            origin = ""
        if (autoFit && visible)
            refit.restart()
    }
    function point(id) { return overrides[id] || positions[id] || Qt.point(0, 0) }
    function moveNode(id, position) {
        autoFit = false
        const updated = Object.assign({}, overrides)
        updated[id] = position
        overrides = updated
    }
    function fit() {
        if (!nodes.length || !viewport.width || !viewport.height)
            return
        const points = nodes.map(node => point(node.id))
        const xs = points.map(p => p.x)
        const ys = points.map(p => p.y)
        const left = Math.min.apply(null, xs), top = Math.min.apply(null, ys)
        const width = Math.max.apply(null, xs) - left, height = Math.max.apply(null, ys) - top
        zoom = Math.max(0.2, Math.min(1.1, (viewport.width - 50) / (width + 185),
            (viewport.height - 50) / (height + 135)))
        pan = Qt.point(viewport.width / 2 - (left + width / 2) * zoom,
                       viewport.height / 2 - (top + height / 2) * zoom)
    }
    function setZoom(factor, x, y) {
        autoFit = false
        const next = Math.max(0.2, Math.min(2.8, zoom * factor))
        const ratio = next / zoom
        pan = Qt.point(x - (x - pan.x) * ratio, y - (y - pan.y) * ratio)
        zoom = next
    }
    function centerNode(key) {
        autoFit = false
        const location = point(key)
        pan = Qt.point(viewport.width / 2 - location.x * zoom, viewport.height / 2 - location.y * zoom)
    }
    function beginSynapse(id) {
        if (!byId[id])
            return
        selected = id
        origin = id
    }
    function selectNode(id) {
        if (origin && origin !== id) {
            connectNodes(origin, id)
            origin = ""
        }
        selected = id
    }
    function closePicker() { picker.close() }
    function selectFirstResult() {
        if (found.length) {
            selected = found[0].id
            centerNode(selected)
        }
    }

    onAdjacencyChanged: Qt.callLater(arrange, false)
    onVisibleChanged: if (visible && autoFit) refit.restart()
    Timer { id: refit; interval: 120; onTriggered: if (graph.autoFit) graph.fit() }

    component Tool: AbstractButton {
        id: tool
        property string glyph: ""
        property string hint: ""
        property bool primary: false
        property bool stretch: false
        implicitHeight: 38
        implicitWidth: text ? contentItem.implicitWidth + 24 : 38
        hoverEnabled: true
        Accessible.name: text || hint
        ToolTip.visible: hovered && hint.length > 0
        ToolTip.text: hint
        ToolTip.delay: 450
        background: Rectangle {
            color: tool.primary ? (graph.dark ? "#c4b2ff" : "#5e3feb")
                                : tool.hovered || tool.activeFocus ? graph.selection : graph.paper
            radius: 8
            border.color: tool.activeFocus ? graph.accent : graph.line
            opacity: tool.enabled ? 1 : 0.5
        }
        contentItem: RowLayout {
            spacing: 7
            Item { Layout.fillWidth: !tool.stretch }
            Icons {
                name: tool.glyph
                visible: !!tool.glyph
                ink: tool.primary ? (graph.dark ? "#201633" : "#ffffff") : graph.muted
                Layout.preferredWidth: 15
                Layout.preferredHeight: 15
            }
            Text {
                visible: !!tool.text
                Layout.fillWidth: tool.stretch
                Layout.minimumWidth: tool.stretch ? 0 : implicitWidth
                text: tool.text
                textFormat: Text.PlainText
                elide: Text.ElideRight
                font.pixelSize: 12
                font.weight: Font.DemiBold
                color: tool.primary ? (graph.dark ? "#201633" : "#ffffff") : graph.ink
            }
            Item { Layout.fillWidth: !tool.stretch }
        }
    }

    Rectangle {
        anchors.fill: parent
        color: graph.surface

        ColumnLayout {
            anchors.fill: parent
            anchors.margins: graph.compact ? 12 : 22
            spacing: 12

            RowLayout {
                Layout.fillWidth: true
                spacing: 11
                Rectangle {
                    Layout.preferredWidth: 42
                    Layout.preferredHeight: 42
                    radius: 11
                    color: graph.selection
                    Icons { anchors.centerIn: parent; width: 24; height: 24; name: "neuro"; ink: graph.accent }
                }
                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: 3
                    Label {
                        text: graph.t("links")
                        color: graph.ink
                        font.pixelSize: graph.compact ? 25 : 31
                        font.weight: Font.Bold
                        font.letterSpacing: -0.8
                    }
                    Label {
                        text: graph.nodes.length + " " + graph.t("graphCount") + "  ·  " +
                              graph.edges.length + " " + graph.t("synapses")
                        color: graph.muted
                        font.pixelSize: 11
                    }
                }
            }
            GridLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                columns: graph.compact ? 1 : 2
                columnSpacing: 14
                rowSpacing: 10

                Rectangle {
                    id: viewport
                    onWidthChanged: if (graph.visible && graph.autoFit) refit.restart()
                    onHeightChanged: if (graph.visible && graph.autoFit) refit.restart()
                    Layout.fillHeight: true
                    Layout.fillWidth: true
                    Layout.minimumHeight: 220
                    color: graph.dark ? "#1e152f" : "#f3edff"
                    border.color: graph.line
                    radius: 13
                    clip: true

                    Image {
                        anchors.fill: parent
                        anchors.margins: 1
                        fillMode: Image.Tile
                        opacity: graph.dark ? 0.75 : 0.52
                        source: "data:image/svg+xml," + encodeURIComponent(
                            '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22">' +
                            '<circle cx="11" cy="11" r="1" fill="' + (graph.dark ? '#67548a' : '#9d86d8') +
                            '"/></svg>')
                    }

                    MouseArea {
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: pressed ? Qt.ClosedHandCursor : Qt.OpenHandCursor
                        property point initial: Qt.point(0, 0)
                        property point previousPan: Qt.point(0, 0)
                        onPressed: mouse => {
                            initial = Qt.point(mouse.x, mouse.y)
                            previousPan = graph.pan
                        }
                        onPositionChanged: mouse => {
                            if (pressed) {
                                graph.autoFit = false
                                graph.pan = Qt.point(previousPan.x + mouse.x - initial.x,
                                                    previousPan.y + mouse.y - initial.y)
                            }
                        }
                        onWheel: wheel => graph.setZoom(Math.pow(1.0018, wheel.angleDelta.y), wheel.x, wheel.y)
                    }
                    PinchHandler {
                        target: null
                        onScaleChanged: delta => graph.setZoom(delta, centroid.position.x, centroid.position.y)
                    }

                    Item {
                        id: world
                        x: graph.pan.x
                        y: graph.pan.y
                        scale: graph.zoom
                        transformOrigin: Item.TopLeft

                        Repeater {
                            model: graph.edges
                            delegate: Shape {
                                id: route
                                required property var modelData
                                readonly property point start: graph.point(modelData.from)
                                readonly property point end: graph.point(modelData.to)
                                readonly property bool active: graph.selected === modelData.from || graph.selected === modelData.to
                                readonly property real dx: end.x - start.x
                                readonly property real dy: end.y - start.y
                                preferredRendererType: Shape.CurveRenderer
                                opacity: graph.query && !(graph.matches(graph.byId[modelData.from], graph.query) ||
                                    graph.matches(graph.byId[modelData.to], graph.query)) ? 0.16 : 1

                                ShapePath {
                                    fillColor: "transparent"
                                    strokeColor: route.active ? (graph.dark ? "#b899ff" : "#7852df") :
                                                              (graph.dark ? "#705e9d" : "#a78adf")
                                    strokeWidth: route.active ? 3.8 : 2.2
                                    capStyle: ShapePath.RoundCap
                                    startX: route.start.x
                                    startY: route.start.y
                                    PathQuad {
                                        x: route.end.x
                                        y: route.end.y
                                        controlX: route.start.x + route.dx * 0.5 - route.dy * 0.18
                                        controlY: route.start.y + route.dy * 0.5 + route.dx * 0.18
                                    }
                                }
                                Rectangle {
                                    x: route.start.x + route.dx * 0.72 - route.dy * 0.07 - width / 2
                                    y: route.start.y + route.dy * 0.72 + route.dx * 0.07 - height / 2
                                    width: route.active ? 9 : 7
                                    height: width
                                    radius: 2
                                    rotation: 45
                                    color: graph.dark ? "#d7c6ff" : "#7951df"
                                    border.color: graph.paper
                                }
                            }
                        }

                        Repeater {
                            model: graph.nodes
                            delegate: Item {
                                id: node
                                required property var modelData
                                width: 122
                                height: 82
                                x: graph.point(modelData.id).x - width / 2
                                y: graph.point(modelData.id).y - 30
                                readonly property bool selectedNode: graph.selected === modelData.id
                                readonly property int degree: graph.adjacency[modelData.id]?.length || 0
                                z: selectedNode ? 2 : 1
                                opacity: graph.matches(modelData, graph.query) ? 1 : 0.26

                                Rectangle {
                                    x: (node.width - width) / 2
                                    y: 30 - height / 2
                                    width: node.selectedNode ? 68 : 57
                                    height: width
                                    radius: width / 2
                                    color: graph.dark ? "#30204e" : "#e6d8ff"
                                    border.width: 1
                                    border.color: graph.dark ? "#6b5697" : "#cfb8fb"
                                }
                                Icons {
                                    x: (node.width - width) / 2
                                    y: 30 - height / 2
                                    name: "neuro"
                                    ink: graph.dark ? "#c4a9ff" : "#a47be9"
                                    height: 59
                                    width: 59
                                }
                                Rectangle {
                                    x: (node.width - width) / 2
                                    y: 30 - height / 2
                                    width: Math.min(49, 33 + node.degree * 4)
                                    height: width
                                    radius: width / 2
                                    border.width: node.selectedNode ? 2 : 1
                                    border.color: node.selectedNode ? "#efddff" : "#d0b2fb"
                                    gradient: Gradient {
                                        GradientStop { position: 0; color: "#b49aff" }
                                        GradientStop { position: 0.65; color: "#6944d5" }
                                        GradientStop { position: 1; color: "#49248e" }
                                    }
                                    Icons { anchors.centerIn: parent; width: 17; height: 17; name: "mail"; ink: "#ffffff" }
                                }
                                Label {
                                    x: 0
                                    y: 59
                                    width: node.width
                                    horizontalAlignment: Text.AlignHCenter
                                    text: graph.subject(node.modelData)
                                    textFormat: Text.PlainText
                                    elide: Text.ElideRight
                                    color: graph.ink
                                    font.pixelSize: 11
                                    font.weight: node.selectedNode ? Font.Bold : Font.Medium
                                    padding: 4
                                    background: Rectangle { color: graph.paper; opacity: 0.87; radius: 5 }
                                }
                                MouseArea {
                                    anchors.fill: parent
                                    cursorShape: pressed ? Qt.ClosedHandCursor : Qt.PointingHandCursor
                                    property point start: Qt.point(0, 0)
                                    property point original: Qt.point(0, 0)
                                    property bool moving: false
                                    property bool creating: false
                                    onPressed: mouse => {
                                        start = mapToItem(world, mouse.x, mouse.y)
                                        original = graph.point(node.modelData.id)
                                        moving = false
                                        creating = (mouse.modifiers & Qt.ShiftModifier) !== 0
                                        if (creating)
                                            graph.beginSynapse(node.modelData.id)
                                    }
                                    onPositionChanged: mouse => {
                                        if (!pressed || creating)
                                            return
                                        const next = mapToItem(world, mouse.x, mouse.y)
                                        const dx = next.x - start.x, dy = next.y - start.y
                                        if (moving || Math.abs(dx) + Math.abs(dy) > 7) {
                                            moving = true
                                            graph.moveNode(node.modelData.id, Qt.point(original.x + dx, original.y + dy))
                                        }
                                    }
                                    onReleased: mouse => {
                                        if (!creating)
                                            return
                                        const location = mapToItem(world, mouse.x, mouse.y)
                                        const other = graph.nodes.find(item => {
                                            if (item.id === node.modelData.id)
                                                return false
                                            const p = graph.point(item.id)
                                            return Math.abs(p.x - location.x) < 30 && Math.abs(p.y - location.y) < 32
                                        })
                                        if (other)
                                            graph.selectNode(other.id)
                                    }
                                    onClicked: if (!moving && !creating) graph.selectNode(node.modelData.id)
                                    onDoubleClicked: if (!graph.origin) graph.openMessage(node.modelData)
                                    onWheel: wheel => {
                                        const cursor = mapToItem(viewport, wheel.x, wheel.y)
                                        graph.setZoom(Math.pow(1.0018, wheel.angleDelta.y), cursor.x, cursor.y)
                                    }
                                }
                            }
                        }
                    }

                    ColumnLayout {
                        anchors.centerIn: parent
                        visible: !graph.nodes.length
                        width: Math.min(parent.width - 38, 320)
                        spacing: 9
                        Icons {
                            Layout.alignment: Qt.AlignHCenter
                            Layout.preferredWidth: 42
                            Layout.preferredHeight: 42
                            name: "neuro"
                            ink: graph.accent
                        }
                        Label {
                            Layout.fillWidth: true
                            text: graph.t("graphEmpty")
                            color: graph.muted
                            wrapMode: Text.Wrap
                            horizontalAlignment: Text.AlignHCenter
                        }
                    }

                    RowLayout {
                        anchors.bottom: parent.bottom
                        anchors.left: parent.left
                        anchors.margins: 11
                        spacing: 4
                        Tool { glyph: "target"; hint: graph.t("fitGraph"); onClicked: { graph.autoFit = true; graph.fit() } }
                        Tool {
                            glyph: "minus"; hint: graph.t("zoomOut")
                            onClicked: graph.setZoom(0.82, viewport.width / 2, viewport.height / 2)
                        }
                        Tool {
                            glyph: "plus"; hint: graph.t("zoomIn")
                            onClicked: graph.setZoom(1.22, viewport.width / 2, viewport.height / 2)
                        }
                        Label {
                            visible: !graph.compact
                            text: Math.round(graph.zoom * 100) + "%"
                            color: graph.muted
                            font.pixelSize: 11
                            leftPadding: 5
                        }
                    }
                    Rectangle {
                        visible: !!graph.origin
                        anchors.top: parent.top
                        anchors.left: parent.left
                        anchors.right: parent.right
                        anchors.margins: 10
                        height: 42
                        radius: 8
                        color: graph.paper
                        border.color: graph.accent
                        RowLayout {
                            anchors.fill: parent
                            anchors.margins: 4
                            Label {
                                Layout.fillWidth: true
                                leftPadding: 7
                                text: graph.t("selectTarget")
                                elide: Text.ElideRight
                                color: graph.ink
                            }
                            Tool { glyph: "search"; hint: graph.t("findMessage"); onClicked: picker.open() }
                            Tool { glyph: "close"; hint: graph.t("cancel"); onClicked: graph.origin = "" }
                        }
                    }
                }

                Rectangle {
                    visible: graph.nodes.length > 0
                    Layout.fillWidth: graph.compact
                    Layout.fillHeight: !graph.compact
                    Layout.preferredWidth: 270
                    Layout.preferredHeight: graph.compact ? 210 : 0
                    color: graph.paper
                    border.color: graph.line
                    radius: 12

                    ScrollView {
                        anchors.fill: parent
                        anchors.margins: 13
                        contentWidth: availableWidth
                        clip: true
                        ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
                        ColumnLayout {
                            width: parent.width
                            spacing: 8
                            Label {
                                Layout.fillWidth: true
                                text: graph.byId[graph.selected] ? graph.subject(graph.byId[graph.selected]) : graph.t("chooseNode")
                                color: graph.ink
                                font.pixelSize: 16
                                font.weight: Font.Bold
                                wrapMode: Text.Wrap
                                textFormat: Text.PlainText
                            }
                            Label {
                                Layout.fillWidth: true
                                visible: !!graph.byId[graph.selected]
                                text: graph.byId[graph.selected]?.from || ""
                                elide: Text.ElideRight
                                textFormat: Text.PlainText
                                color: graph.muted
                                font.pixelSize: 12
                            }
                            Tool {
                                Layout.fillWidth: true
                                glyph: "mail"
                                text: graph.t("openMessage")
                                primary: true
                                enabled: !!graph.byId[graph.selected]
                                onClicked: graph.openMessage(graph.byId[graph.selected])
                            }
                            Tool {
                                Layout.fillWidth: true
                                glyph: "link"
                                text: graph.t("connectSynapse")
                                enabled: !!graph.byId[graph.selected]
                                onClicked: graph.beginSynapse(graph.selected)
                            }
                            Label {
                                visible: graph.neighbors.length > 0
                                Layout.topMargin: 5
                                text: graph.t("nearby")
                                color: graph.muted
                                font.pixelSize: 11
                                font.weight: Font.DemiBold
                            }
                            Repeater {
                                model: graph.neighbors
                                delegate: RowLayout {
                                    id: neighbor
                                    required property var modelData
                                    readonly property var other: graph.byId[modelData.from === graph.selected ? modelData.to : modelData.from]
                                    Layout.fillWidth: true
                                    spacing: 4
                                    Tool {
                                        Layout.fillWidth: true
                                        stretch: true
                                        glyph: "mail"
                                        text: graph.subject(neighbor.other)
                                        enabled: !!neighbor.other
                                        onClicked: graph.openMessage(neighbor.other)
                                    }
                                    Tool {
                                        glyph: "unlink"
                                        hint: graph.t("disconnectSynapse")
                                        onClicked: graph.disconnectNodes(neighbor.modelData.from, neighbor.modelData.to)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Label {
                visible: !graph.compact && graph.nodes.length > 0
                text: graph.t("graphInstructions")
                color: graph.muted
                font.pixelSize: 11
            }
        }
    }

    Popup {
        id: picker
        parent: Overlay.overlay
        anchors.centerIn: parent
        width: Math.min(parent.width - 24, 470)
        height: Math.min(parent.height - 24, 410)
        padding: 15
        modal: true
        background: Rectangle { color: graph.paper; border.color: graph.line; radius: 12 }
        onOpened: { targetQuery.clear(); targetQuery.forceActiveFocus() }
        contentItem: ColumnLayout {
            spacing: 8
            TextField {
                id: targetQuery
                Layout.fillWidth: true
                placeholderText: graph.t("findMessage")
            }
            ListView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                clip: true
                spacing: 4
                model: graph.targets.filter(item => item.id !== graph.origin && graph.matches(item, targetQuery.text) &&
                    !graph.edges.some(edge => (edge.from === graph.origin && edge.to === item.id) ||
                                              (edge.to === graph.origin && edge.from === item.id)))
                ScrollBar.vertical: ScrollBar {}
                delegate: Tool {
                    required property var modelData
                    width: ListView.view.width
                    stretch: true
                    glyph: "mail"
                    text: graph.subject(modelData)
                    onClicked: { graph.selectNode(modelData.id); picker.close() }
                }
            }
        }
    }
}
