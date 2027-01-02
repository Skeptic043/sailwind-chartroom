import Foundation

/// One chart tool's shortcut as the page sends it to the Settings window.
public struct ToolShortcut: Equatable {
    public var mode: String
    public var label: String
    public var key: String

    public init(mode: String, label: String, key: String) {
        self.mode = mode
        self.label = label
        self.key = key
    }
}

/// One choice in a Settings list, such as a theme, as the page names it.
public struct SettingChoice: Equatable {
    public var id: String
    public var label: String
}

/// One adjustable colour slot in the Theme tab.
public struct ColorSlot: Equatable {
    public var id: String
    public var label: String
    public var group: String
}

/// What the Settings window edits. The page owns and saves these; the window only shows them.
/// The same rules as desktop/SettingsRules.cs.
public struct AppSettings: Equatable {
    public var tools: [ToolShortcut]
    public var checkForUpdates: Bool
    public var interfaceSize: Int
    public var theme: String
    public var appearance: String
    /// The theme and appearance choices the page offers, and whether the page is dark now.
    public var themes: [SettingChoice] = []
    public var appearances: [SettingChoice] = []
    public var paperTexture = "theme"
    public var sharpCorners = false
    public var paperTextures: [SettingChoice] = []
    public var colorSlots: [ColorSlot] = []
    public var themeDefaults: [String: [String: String]] = [:]
    public var customColors: [String: [String: String]] = [:]
    /// The default icon size for locations, encounters and notes, and the sizes the page offers.
    public var iconSize = "normal"
    public var iconSizes: [SettingChoice] = []
    /// Whose calendar seasons follow, Climate's or Realistic Skies', and the calendars the page offers.
    public var seasonCalendar = "climate"
    public var seasonCalendars: [SettingChoice] = []
    public var dark = true
    public var shareViewSettings = false
    public var followGameChart = true
    public var followDesktopChart = true
    /// Whether a port reached with Voyage Recorder clears its search areas and rough areas.
    public static let compassPoints = [8, 16, 32]
    public var searchPoints = 16
    public var clearReachedAreas = true
    public var dimUnselectedSameType = true
    public var dimUnselectedOpacity = 35

    public init(tools: [ToolShortcut], checkForUpdates: Bool, interfaceSize: Int, theme: String = "chartroom", appearance: String = "system") {
        self.tools = tools
        self.checkForUpdates = checkForUpdates
        self.interfaceSize = interfaceSize
        self.theme = theme
        self.appearance = appearance
    }

    /// Interface sizes offered, in percent. 0 means the default size.
    public static let interfaceSizes = [0, 100, 125, 150, 175, 200]

    // F fits the chart and I opens the island library; neither can be reassigned.
    private static let fixedKeys = ["f": "fit the chart", "i": "open the island library"]

    public static func parse(_ value: Any?) -> AppSettings? {
        guard let object = value as? [String: Any], let tools = object["tools"] as? [Any], !tools.isEmpty else { return nil }
        var list: [ToolShortcut] = []
        for tool in tools {
            guard let entry = tool as? [String: Any], let mode = entry["mode"] as? String,
                  let label = entry["label"] as? String, let key = entry["key"] as? String else { return nil }
            list.append(ToolShortcut(mode: mode, label: label, key: key))
        }
        var size = 0
        if let number = JSONValue.number(object["interfaceSize"]), let whole = Int(exactly: number), interfaceSizes.contains(whole) { size = whole }
        var settings = AppSettings(tools: list, checkForUpdates: JSONValue.bool(object["checkForUpdates"]) != false, interfaceSize: size,
                                   theme: object["theme"] as? String ?? "chartroom", appearance: object["appearance"] as? String ?? "system")
        settings.themes = choices(object["themes"])
        settings.appearances = choices(object["appearances"])
        settings.paperTexture = object["paperTexture"] as? String ?? "theme"
        settings.sharpCorners = JSONValue.bool(object["sharpCorners"]) == true
        settings.paperTextures = choices(object["paperTextures"])
        settings.colorSlots = slots(object["colorSlots"])
        settings.themeDefaults = colorMaps(object["themeDefaults"])
        settings.customColors = colorMaps(object["customColors"])
        settings.iconSize = object["iconSize"] as? String ?? "normal"
        settings.iconSizes = choices(object["iconSizes"])
        settings.seasonCalendar = object["seasonCalendar"] as? String ?? "climate"
        settings.seasonCalendars = choices(object["seasonCalendars"])
        settings.dark = JSONValue.bool(object["dark"]) != false
        settings.shareViewSettings = JSONValue.bool(object["shareViewSettings"]) == true
        settings.followGameChart = JSONValue.bool(object["followGameChart"]) != false
        settings.followDesktopChart = JSONValue.bool(object["followDesktopChart"]) != false
        if let number = JSONValue.number(object["searchPoints"]), let whole = Int(exactly: number), compassPoints.contains(whole) { settings.searchPoints = whole }
        settings.clearReachedAreas = JSONValue.bool(object["clearReachedAreas"]) != false
        settings.dimUnselectedSameType = JSONValue.bool(object["dimUnselectedSameType"]) != false
        if let number = JSONValue.number(object["dimUnselectedOpacity"]), let whole = Int(exactly: number) { settings.dimUnselectedOpacity = min(90, max(5, whole)) }
        return settings
    }

    private static func choices(_ value: Any?) -> [SettingChoice] {
        (value as? [Any] ?? []).compactMap { choice in
            guard let entry = choice as? [String: Any], let id = entry["id"] as? String, let label = entry["label"] as? String else { return nil }
            return SettingChoice(id: id, label: label)
        }
    }

    private static func slots(_ value: Any?) -> [ColorSlot] {
        (value as? [Any] ?? []).compactMap { slot in
            guard let entry = slot as? [String: Any], let id = entry["id"] as? String, let label = entry["label"] as? String else { return nil }
            return ColorSlot(id: id, label: label, group: entry["group"] as? String ?? "ui")
        }
    }

    private static func colorMaps(_ value: Any?) -> [String: [String: String]] {
        guard let object = value as? [String: Any] else { return [:] }
        var result: [String: [String: String]] = [:]
        for (key, raw) in object {
            guard let inner = raw as? [String: Any] else { continue }
            var map: [String: String] = [:]
            for (slot, val) in inner {
                if let hex = val as? String, !hex.isEmpty { map[slot] = hex }
            }
            if !map.isEmpty { result[key] = map }
        }
        return result
    }

    /// Nil when every key is one letter or number, unique, and not a fixed key; otherwise what to fix.
    public static func shortcutProblem(_ tools: [ToolShortcut]) -> String? {
        var owners: [String: String] = [:]
        for tool in tools {
            let key = tool.key.trimmingCharacters(in: .whitespaces).lowercased()
            guard key.count == 1, let character = key.unicodeScalars.first, character.isASCII,
                  CharacterSet.alphanumerics.contains(character) else { return "Choose one letter or number for \(tool.label)." }
            if let use = fixedKeys[key] { return "\(key.uppercased()) is already used to \(use)." }
            if let other = owners[key] { return "\(other) and \(tool.label) can't share \(key.uppercased())." }
            owners[key] = tool.label
        }
        return nil
    }
}
