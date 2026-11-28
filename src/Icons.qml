import QtQuick

Item {
    id: icon
    property string name: ""
    property color ink: "#102b29"
    implicitWidth: 20
    implicitHeight: 20

    readonly property var shapes: ({
        inbox: "M4 4 L20 4 L22 14 L22 20 L2 20 L2 14 Z M2 14 L8 14 L10 17 L14 17 L16 14 L22 14",
        star: "M12 2 L15 8.5 L22 9.5 L17 14.5 L18 22 L12 18.5 L6 22 L7 14.5 L2 9.5 L9 8.5 Z",
        clock: "M12 2 C6.5 2 2 6.5 2 12 C2 17.5 6.5 22 12 22 C17.5 22 22 17.5 22 12 C22 6.5 17.5 2 12 2 Z M12 6 L12 12 L16 14",
        send: "M2 11 L22 2 L17 22 L12 14 Z M12 14 L22 2",
        archive: "M3 5 L21 5 L21 9 L3 9 Z M5 9 L5 21 L19 21 L19 9 M9 13 L15 13",
        pencil: "M3 21 L4 15 L16 3 C18 1 23 6 21 8 L9 20 Z M14 5 L19 10",
        search: "M10 3 C6 3 3 6 3 10 C3 14 6 17 10 17 C14 17 17 14 17 10 C17 6 14 3 10 3 Z M15 15 L22 22",
        refresh: "M21 10 C20 5 17 3 12 3 C7 3 4 6 3 10 M17 8 L21 10 L22 5 M3 14 C4 19 7 21 12 21 C17 21 20 18 21 14 M7 16 L3 14 L2 19",
        plus: "M12 4 L12 20 M4 12 L20 12",
        layers: "M12 2 L22 7 L12 12 L2 7 Z M2 12 L12 17 L22 12 M2 17 L12 22 L22 17",
        link: "M9 15 L15 9 M9 17 L7 19 C4 22 0 18 3 15 L8 10 C10 8 12 9 13 10 M15 7 L17 5 C20 2 24 6 21 9 L16 14 C14 16 12 15 11 14",
        settings: "M3 6 L21 6 M3 12 L21 12 M3 18 L21 18 M8 3 L8 9 M16 9 L16 15 M11 15 L11 21",
        up: "M6 15 L12 9 L18 15",
        down: "M6 9 L12 15 L18 9",
        reply: "M9 5 L3 11 L9 17 M3 11 L15 11 C19 11 22 14 22 19",
        more: "M4 12 L5 12 M11.5 12 L12.5 12 M19 12 L20 12",
        check: "M4 12 L9 17 L21 5",
        close: "M5 5 L19 19 M19 5 L5 19",
        menu: "M3 5 L21 5 M3 12 L21 12 M3 19 L21 19",
        back: "M14 5 L7 12 L14 19 M7 12 L22 12",
        spark: "M12 2 C13 8 16 11 22 12 C16 13 13 16 12 22 C11 16 8 13 2 12 C8 11 11 8 12 2 Z",
        tag: "M3 3 L12 3 L22 13 L13 22 L3 12 Z M7 7 L8 7",
        bell: "M5 17 L7 14 L7 9 C7 2 17 2 17 9 L17 14 L19 17 Z M10 21 L14 21",
        mail: "M3 5 L21 5 L21 19 L3 19 Z M3 6 L12 13 L21 6",
        calendar: "M3 5 L21 5 L21 21 L3 21 Z M3 10 L21 10 M8 2 L8 7 M16 2 L16 7",
        people: "M3 20 C3 13 15 13 15 20 M9 4 C5 4 5 12 9 12 C13 12 13 4 9 4 M17 5 C21 5 21 11 17 12 M17 15 C20 15 22 17 22 20",
        gmail: "M3 19 L3 6 L12 13 L21 6 L21 19 M3 6 L5 4 L12 10 L19 4 L21 6",
        yahoo: "M3 4 L9 4 M5 5 L11 13 L17 5 M15 4 L21 4 M11 13 L11 20 M7 20 L15 20 M19 14 L18 17 M17.5 20 L18 20",
        spaces: "M3 7 L10 7 L10 3 L21 3 L21 15 L14 15 L14 21 L3 21 Z M10 7 L14 7 L14 15",
        neuro: "M12 7 L12 2 M12 22 L12 17 M7 12 L2 12 M22 12 L17 12 M8 8 L4 4 M16 16 L20 20 M8 16 L4 20 M16 8 L20 4 M12 7 C5 7 5 17 12 17 C19 17 19 7 12 7 Z",
        target: "M12 2 L12 6 M12 18 L12 22 M2 12 L6 12 M18 12 L22 12 M12 6 C4 6 4 18 12 18 C20 18 20 6 12 6 Z",
        minus: "M4 12 L20 12",
        unlink: "M8 3 L9 6 M3 8 L6 9 M15 18 L16 21 M18 15 L21 16 M9 15 L7 17 C4 20 0 16 3 13 L7 9 M15 9 L17 7 C20 4 24 8 21 11 L17 15",
        mobile: "M7 2 L17 2 L17 22 L7 22 Z M10 18 L14 18",
        eye: "M2 12 C7 3 17 3 22 12 C17 21 7 21 2 12 Z M12 9 C8 9 8 15 12 15 C16 15 16 9 12 9 Z",
        trash: "M4 6 L20 6 M9 6 L9 3 L15 3 L15 6 M6 6 L7 21 L17 21 L18 6 M10 10 L10 17 M14 10 L14 17"
    })

    Image {
        anchors.fill: parent
        sourceSize: Qt.size(40, 40)
        source: {
            const data = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">' +
                '<path fill="none" stroke="' + ink.toString() + '" stroke-width="1.75" stroke-linecap="round" ' +
                'stroke-linejoin="round" d="' + (shapes[name] || shapes.mail) + '"/></svg>'
            return "data:image/svg+xml," + encodeURIComponent(data)
        }
    }
}
