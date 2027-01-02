import AppKit
import ChartroomCore

/// The tabbed, scrollable Settings sheet: General, Theme and Shortcuts, with OK, Cancel and Apply.
/// The macOS counterpart of desktop/SettingsForm.cs.
final class SettingsWindow: NSObject, NSTextFieldDelegate {
    private final class FlippedView: NSView {
        override var isFlipped: Bool { true }
    }

    private struct ColorRow {
        let slot: ColorSlot
        let well: NSColorWell
        let hexLabel: NSTextField
        let reset: NSButton
    }

    let window: NSWindow
    private let current: AppSettings
    private let defaults: [ToolShortcut]
    private let apply: (AppSettings) -> Void
    private var shortcutFields: [(tool: ToolShortcut, field: NSTextField)] = []
    private var colorRows: [ColorRow] = []
    private var customColors: [String: [String: String]]
    private let theme = NSPopUpButton()
    private let appearance = NSPopUpButton()
    private let paperTexture = NSPopUpButton()
    private let sharpCorners = NSButton(checkboxWithTitle: "Sharp corners", target: nil, action: nil)
    private let iconSize = NSPopUpButton()
    private let seasonCalendar = NSPopUpButton()
    private let searchPoints = NSPopUpButton()
    private let interfaceSize = NSPopUpButton()
    private let checkUpdates = NSButton(checkboxWithTitle: "Check for updates when Chartroom starts", target: nil, action: nil)
    private let clearReachedAreas = NSButton(checkboxWithTitle: "Clear search areas and rough areas for places you reach", target: nil, action: nil)
    private let dimUnselectedSameType = NSButton(checkboxWithTitle: "Dim unselected items of the same type", target: nil, action: nil)
    private let dimUnselectedOpacity = NSSlider(value: 35, minValue: 5, maxValue: 90, target: nil, action: nil)
    private let shareViewSettings = NSButton(checkboxWithTitle: "Share View settings across charts", target: nil, action: nil)
    private let followGameChart = NSButton(checkboxWithTitle: "Automatically swap charts to follow Chartroom at Sea", target: nil, action: nil)
    private let followDesktopChart = NSButton(checkboxWithTitle: "Automatically swap mobile devices to follow desktop", target: nil, action: nil)
    private let shortcutError = NSTextField(labelWithString: "")
    private lazy var resetThemeColors = NSButton(title: "Reset colors for this theme", target: self, action: #selector(resetAllThemeColors))

    /// - Parameter apply: Receives the settings on OK and Apply, after they have been checked.
    init(settings: AppSettings, defaults: [ToolShortcut], apply: @escaping (AppSettings) -> Void) {
        current = settings
        self.defaults = defaults
        self.apply = apply
        customColors = settings.customColors
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 520, height: 540), styleMask: [.titled, .resizable], backing: .buffered, defer: false)
        super.init()
        window.title = "Settings"
        window.minSize = NSSize(width: 440, height: 360)
        window.isReleasedWhenClosed = false

        // --- General tab ---
        fill(searchPoints, AppSettings.compassPoints.map { String($0) }, selected: AppSettings.compassPoints.firstIndex(of: settings.searchPoints))
        fill(interfaceSize, AppSettings.interfaceSizes.map { $0 == 0 ? "Default (100%)" : "\($0)%" }, selected: AppSettings.interfaceSizes.firstIndex(of: settings.interfaceSize))
        fill(iconSize, settings.iconSizes.map(\.label), selected: settings.iconSizes.firstIndex { $0.id == settings.iconSize })
        fill(seasonCalendar, settings.seasonCalendars.map(\.label), selected: settings.seasonCalendars.firstIndex { $0.id == settings.seasonCalendar })
        checkUpdates.state = settings.checkForUpdates ? .on : .off
        clearReachedAreas.state = settings.clearReachedAreas ? .on : .off
        dimUnselectedSameType.state = settings.dimUnselectedSameType ? .on : .off
        dimUnselectedOpacity.integerValue = min(90, max(5, settings.dimUnselectedOpacity))
        dimUnselectedOpacity.isEnabled = settings.dimUnselectedSameType
        shareViewSettings.state = settings.shareViewSettings ? .on : .off
        followGameChart.state = settings.followGameChart ? .on : .off
        followDesktopChart.state = settings.followDesktopChart ? .on : .off

        let generalStack = makeTabStack([
            heading("Display"),
            grid([
                [NSTextField(labelWithString: "Text and interface size"), interfaceSize],
                [NSTextField(labelWithString: "Default icon size"), iconSize]
            ]),
            shareViewSettings, followGameChart, followDesktopChart,
            heading("Tools"),
            grid([[NSTextField(labelWithString: "Compass points"), searchPoints]]),
            dimUnselectedSameType,
            grid([[NSTextField(labelWithString: "Dimmed item opacity"), dimUnselectedOpacity]]),
            heading("Voyage Recorder"), clearReachedAreas,
            heading("Updates"), checkUpdates,
            heading("Mods"),
            grid([[NSTextField(labelWithString: "Seasons"), seasonCalendar]])
        ])

        // --- Theme tab ---
        fill(theme, settings.themes.map(\.label), selected: settings.themes.firstIndex { $0.id == settings.theme })
        fill(appearance, settings.appearances.map(\.label), selected: settings.appearances.firstIndex { $0.id == settings.appearance })
        fill(paperTexture, settings.paperTextures.map(\.label), selected: settings.paperTextures.firstIndex { $0.id == settings.paperTexture })
        sharpCorners.state = settings.sharpCorners ? .on : .off
        theme.target = self
        theme.action = #selector(paletteSelectionChanged)
        appearance.target = self
        appearance.action = #selector(paletteSelectionChanged)
        paperTexture.target = self
        paperTexture.action = #selector(settingChanged)
        sharpCorners.target = self
        sharpCorners.action = #selector(settingChanged)

        var themeViews: [NSView] = [
            heading("Look"),
            grid([
                [NSTextField(labelWithString: "Theme"), theme],
                [NSTextField(labelWithString: "Light or dark"), appearance],
                [NSTextField(labelWithString: "Paper texture"), paperTexture]
            ]),
            sharpCorners
        ]
        let uiSlots = settings.colorSlots.filter { $0.group == "ui" }
        let markSlots = settings.colorSlots.filter { $0.group != "ui" }
        if !uiSlots.isEmpty {
            themeViews.append(heading("UI and chart colours"))
            themeViews.append(makeColorGrid(uiSlots))
        }
        if !markSlots.isEmpty {
            themeViews.append(heading("Chart mark colours"))
            themeViews.append(makeColorGrid(markSlots))
        }
        if !settings.colorSlots.isEmpty {
            themeViews.append(resetThemeColors)
        }
        let themeStack = makeTabStack(themeViews)

        // --- Shortcuts tab ---
        var shortcutRows: [[NSView]] = []
        for tool in settings.tools {
            let field = NSTextField(string: tool.key.uppercased())
            field.alignment = .center
            field.delegate = self
            field.widthAnchor.constraint(equalToConstant: 40).isActive = true
            shortcutFields.append((tool, field))
            shortcutRows.append([NSTextField(labelWithString: tool.label), field])
        }
        shortcutError.textColor = .systemRed
        shortcutError.isHidden = true
        let restore = NSButton(title: "Restore defaults", target: self, action: #selector(restoreDefaults))
        let shortcutsStack = makeTabStack([heading("Tool shortcuts"), grid(shortcutRows), shortcutError, restore])

        let tabView = NSTabView()
        tabView.addTabViewItem(makeTabItem("General", content: generalStack))
        tabView.addTabViewItem(makeTabItem("Theme", content: themeStack))
        tabView.addTabViewItem(makeTabItem("Shortcuts", content: shortcutsStack))

        for control in [searchPoints, interfaceSize, iconSize, seasonCalendar, checkUpdates, clearReachedAreas, dimUnselectedSameType, dimUnselectedOpacity, shareViewSettings, followGameChart, followDesktopChart] as [NSControl] {
            control.target = self
            control.action = #selector(settingChanged)
        }

        let closeBtn = NSButton(title: "Close", target: self, action: #selector(close))
        closeBtn.keyEquivalent = "\u{1b}"
        let buttons = NSStackView(views: [NSView(), closeBtn])
        buttons.orientation = .horizontal
        buttons.distribution = .fill

        let root = NSStackView(views: [tabView, buttons])
        root.orientation = .vertical
        root.alignment = .leading
        root.spacing = 12
        root.edgeInsets = NSEdgeInsets(top: 14, left: 14, bottom: 14, right: 14)
        tabView.widthAnchor.constraint(equalTo: root.widthAnchor, constant: -28).isActive = true
        buttons.widthAnchor.constraint(equalTo: root.widthAnchor, constant: -28).isActive = true

        window.contentView = root
        refreshColorRows()
    }

    private func makeTabStack(_ views: [NSView]) -> NSStackView {
        let stack = NSStackView(views: views)
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 10
        stack.edgeInsets = NSEdgeInsets(top: 12, left: 12, bottom: 12, right: 12)
        return stack
    }

    private func makeTabItem(_ title: String, content: NSView) -> NSTabViewItem {
        let scroll = NSScrollView()
        scroll.hasVerticalScroller = true
        scroll.drawsBackground = false
        let doc = FlippedView()
        doc.translatesAutoresizingMaskIntoConstraints = false
        content.translatesAutoresizingMaskIntoConstraints = false
        doc.addSubview(content)
        NSLayoutConstraint.activate([
            content.topAnchor.constraint(equalTo: doc.topAnchor),
            content.leadingAnchor.constraint(equalTo: doc.leadingAnchor),
            content.trailingAnchor.constraint(equalTo: doc.trailingAnchor),
            content.bottomAnchor.constraint(equalTo: doc.bottomAnchor)
        ])
        scroll.documentView = doc
        let item = NSTabViewItem(identifier: title)
        item.label = title
        item.view = scroll
        return item
    }

    private func makeColorGrid(_ slots: [ColorSlot]) -> NSGridView {
        var rows: [[NSView]] = []
        for slot in slots {
            let well = NSColorWell()
            well.widthAnchor.constraint(equalToConstant: 44).isActive = true
            well.heightAnchor.constraint(equalToConstant: 24).isActive = true
            well.target = self
            well.action = #selector(colorWellChanged(_:))
            let hexLabel = NSTextField(labelWithString: "#808080")
            hexLabel.font = .monospacedSystemFont(ofSize: 11, weight: .regular)
            let reset = NSButton(title: "Reset", target: self, action: #selector(resetSingleColor(_:)))
            let index = colorRows.count
            well.tag = index
            reset.tag = index
            colorRows.append(ColorRow(slot: slot, well: well, hexLabel: hexLabel, reset: reset))
            rows.append([NSTextField(labelWithString: slot.label), well, hexLabel, reset])
        }
        return grid(rows)
    }

    private func heading(_ text: String) -> NSTextField {
        let label = NSTextField(labelWithString: text)
        label.font = .boldSystemFont(ofSize: NSFont.systemFontSize)
        return label
    }

    private func grid(_ rows: [[NSView]]) -> NSGridView {
        let grid = NSGridView(views: rows)
        grid.rowSpacing = 6
        grid.columnSpacing = 12
        grid.rowAlignment = .firstBaseline
        return grid
    }

    private func fill(_ popup: NSPopUpButton, _ titles: [String], selected: Int?) {
        popup.addItems(withTitles: titles)
        if !titles.isEmpty { popup.selectItem(at: selected ?? 0) }
    }

    private func activePaletteKey() -> String {
        let themeId = current.themes.indices.contains(theme.indexOfSelectedItem) ? current.themes[theme.indexOfSelectedItem].id : current.theme
        let appearanceId = current.appearances.indices.contains(appearance.indexOfSelectedItem) ? current.appearances[appearance.indexOfSelectedItem].id : current.appearance
        let mode = appearanceId == "light" ? "light" : appearanceId == "dark" ? "dark" : (current.dark ? "dark" : "light")
        return "\(themeId):\(mode)"
    }

    private func defaultSlotHex(_ key: String, _ slotId: String) -> String {
        current.themeDefaults[key]?[slotId] ?? "#808080"
    }

    private func currentSlotHex(_ key: String, _ slotId: String) -> String {
        customColors[key]?[slotId] ?? defaultSlotHex(key, slotId)
    }

    private func refreshColorRows() {
        let key = activePaletteKey()
        let overrides = customColors[key]
        for row in colorRows {
            let customized = overrides?[row.slot.id] != nil
            let hex = currentSlotHex(key, row.slot.id)
            row.well.color = parseHex(hex)
            row.hexLabel.stringValue = hex
            row.reset.isEnabled = customized
        }
        resetThemeColors.isEnabled = !(overrides?.isEmpty ?? true)
    }

    private func parseHex(_ hex: String) -> NSColor {
        let clean = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        guard clean.count == 6, let value = UInt32(clean, radix: 16) else { return .gray }
        let r = CGFloat((value >> 16) & 0xFF) / 255.0
        let g = CGFloat((value >> 8) & 0xFF) / 255.0
        let b = CGFloat(value & 0xFF) / 255.0
        return NSColor(srgbRed: r, green: g, blue: b, alpha: 1.0)
    }

    private func formatHex(_ color: NSColor) -> String {
        guard let rgb = color.usingColorSpace(.sRGB) else { return "#808080" }
        let r = Int(round(max(0, min(1, rgb.redComponent)) * 255))
        let g = Int(round(max(0, min(1, rgb.greenComponent)) * 255))
        let b = Int(round(max(0, min(1, rgb.blueComponent)) * 255))
        return String(format: "#%02x%02x%02x", r, g, b)
    }

    @objc private func paletteSelectionChanged() {
        refreshColorRows()
        applySettingsNow()
    }

    @objc private func settingChanged() {
        applySettingsNow()
    }

    @objc private func colorWellChanged(_ sender: NSColorWell) {
        guard colorRows.indices.contains(sender.tag) else { return }
        let row = colorRows[sender.tag]
        let key = activePaletteKey()
        let picked = formatHex(sender.color)
        if picked.caseInsensitiveCompare(defaultSlotHex(key, row.slot.id)) == .orderedSame {
            customColors[key]?[row.slot.id] = nil
            if customColors[key]?.isEmpty == true { customColors[key] = nil }
        } else {
            var map = customColors[key] ?? [:]
            map[row.slot.id] = picked
            customColors[key] = map
        }
        refreshColorRows()
        applySettingsNow()
    }

    @objc private func resetSingleColor(_ sender: NSButton) {
        guard colorRows.indices.contains(sender.tag) else { return }
        let row = colorRows[sender.tag]
        let key = activePaletteKey()
        customColors[key]?[row.slot.id] = nil
        if customColors[key]?.isEmpty == true { customColors[key] = nil }
        refreshColorRows()
        applySettingsNow()
    }

    @objc private func resetAllThemeColors() {
        customColors[activePaletteKey()] = nil
        refreshColorRows()
        applySettingsNow()
    }

    // Each shortcut is one key, shown in capitals: typing replaces what was there.
    func controlTextDidChange(_ notification: Notification) {
        guard let field = notification.object as? NSTextField else { return }
        field.stringValue = String(field.stringValue.suffix(1)).uppercased()
        applySettingsNow()
    }

    @objc private func restoreDefaults() {
        for (tool, field) in shortcutFields {
            if let original = defaults.first(where: { $0.mode == tool.mode }) { field.stringValue = original.key.uppercased() }
        }
        applySettingsNow()
    }

    @objc private func close() {
        window.sheetParent?.endSheet(window)
    }

    private func applySettingsNow() {
        let tools = shortcutFields.map { entry in
            ToolShortcut(mode: entry.tool.mode, label: entry.tool.label, key: entry.field.stringValue.trimmingCharacters(in: .whitespaces).lowercased())
        }
        if let problem = AppSettings.shortcutProblem(tools) {
            shortcutError.stringValue = problem
            shortcutError.isHidden = false
            return
        }
        shortcutError.isHidden = true
        func pick(_ popup: NSPopUpButton, _ choices: [SettingChoice], _ fallback: String) -> String {
            choices.indices.contains(popup.indexOfSelectedItem) ? choices[popup.indexOfSelectedItem].id : fallback
        }
        var applied = AppSettings(tools: tools, checkForUpdates: checkUpdates.state == .on,
                                  interfaceSize: AppSettings.interfaceSizes[max(0, interfaceSize.indexOfSelectedItem)],
                                  theme: pick(theme, current.themes, current.theme), appearance: pick(appearance, current.appearances, current.appearance))
        applied.paperTexture = pick(paperTexture, current.paperTextures, current.paperTexture)
        applied.sharpCorners = sharpCorners.state == .on
        applied.customColors = customColors.filter { !$0.value.isEmpty }
        applied.searchPoints = AppSettings.compassPoints[max(0, searchPoints.indexOfSelectedItem)]
        applied.clearReachedAreas = clearReachedAreas.state == .on
        applied.dimUnselectedSameType = dimUnselectedSameType.state == .on
        dimUnselectedOpacity.isEnabled = applied.dimUnselectedSameType
        applied.dimUnselectedOpacity = min(90, max(5, dimUnselectedOpacity.integerValue))
        applied.shareViewSettings = shareViewSettings.state == .on
        applied.followGameChart = followGameChart.state == .on
        applied.followDesktopChart = followDesktopChart.state == .on
        applied.iconSize = pick(iconSize, current.iconSizes, current.iconSize)
        applied.seasonCalendar = pick(seasonCalendar, current.seasonCalendars, current.seasonCalendar)
        apply(applied)
    }
}
