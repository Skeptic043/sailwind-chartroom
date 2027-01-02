using Gtk;

namespace SailwindChartroom.Linux;

/// <summary>Native GTK4 Settings dialog mirroring desktop/SettingsForm.cs and SettingsRules.cs.</summary>
internal sealed class SettingsWindow
{
    private sealed record ColorRow(ColorSlot Slot, Entry HexEntry, Button ResetButton);

    private readonly Window window;
    private readonly AppSettings current;
    private readonly IReadOnlyList<ToolShortcut> defaults;
    private readonly Action<AppSettings> apply;
    private readonly List<(ToolShortcut Tool, Entry Entry)> shortcutEntries = [];
    private readonly List<ColorRow> colorRows = [];
    private readonly Dictionary<string, Dictionary<string, string>> customColors = new(StringComparer.Ordinal);
    private readonly DropDown searchPoints;
    private readonly DropDown themeDropDown;
    private readonly DropDown appearanceDropDown;
    private readonly DropDown paperTextureDropDown;
    private readonly CheckButton sharpCorners;
    private readonly DropDown interfaceSizeDropDown;
    private readonly DropDown iconSizeDropDown;
    private readonly DropDown seasonCalendarDropDown;
    private readonly CheckButton shareViewSettings;
    private readonly CheckButton followGameChart;
    private readonly CheckButton followDesktopChart;
    private readonly CheckButton checkUpdates;
    private readonly CheckButton clearReachedAreas;
    private readonly CheckButton dimUnselectedSameType;
    private readonly SpinButton dimUnselectedOpacity;
    private readonly CheckButton limitNavigatorFixes;
    private readonly SpinButton navigatorFixLimit;
    private readonly Button resetThemeColors;
    private readonly Label shortcutError;
    private bool refreshingColors;
    private bool loading = true;

    public SettingsWindow(Window parent, AppSettings current, IReadOnlyList<ToolShortcut> defaults, Action<AppSettings> apply)
    {
        this.current = current;
        this.defaults = defaults;
        this.apply = apply;
        foreach (var (key, map) in current.CustomColors)
            customColors[key] = new Dictionary<string, string>(map, StringComparer.Ordinal);

        window = Window.New();
        window.SetTitle("Settings");
        window.SetTransientFor(parent);
        window.SetModal(true);
        window.SetResizable(true);
        window.SetDefaultSize(540, 560);

        var root = Box.New(Orientation.Vertical, 10);
        root.SetMarginTop(12);
        root.SetMarginBottom(12);
        root.SetMarginStart(12);
        root.SetMarginEnd(12);

        var notebook = Notebook.New();
        notebook.SetVexpand(true);

        // --- General tab ---
        var generalBox = Box.New(Orientation.Vertical, 10);
        generalBox.SetMarginTop(10);
        generalBox.SetMarginBottom(10);
        generalBox.SetMarginStart(10);
        generalBox.SetMarginEnd(10);

        interfaceSizeDropDown = MakeDropDown(
            AppSettings.InterfaceSizes.Select(size => size == 0 ? "Default (100%)" : $"{size}%").ToArray(),
            Array.IndexOf(AppSettings.InterfaceSizes, current.InterfaceSize));
        iconSizeDropDown = MakeDropDown(current.IconSizes.Select(c => c.Label).ToArray(),
            current.IconSizes.ToList().FindIndex(c => c.Id == current.IconSize));
        seasonCalendarDropDown = MakeDropDown(current.SeasonCalendars.Select(c => c.Label).ToArray(),
            current.SeasonCalendars.ToList().FindIndex(c => c.Id == current.SeasonCalendar));

        var displayFrame = Frame.New("Display");
        var displayGrid = MakeGrid();
        (string Label, Widget Control)[] displayRows =
        [
            ("Text and interface size", interfaceSizeDropDown),
            ("Default icon size", iconSizeDropDown)
        ];
        for (int i = 0; i < displayRows.Length; i++)
        {
            var lbl = Label.New(displayRows[i].Label);
            lbl.SetHalign(Align.Start);
            displayGrid.Attach(lbl, 0, i, 1, 1);
            displayGrid.Attach(displayRows[i].Control, 1, i, 1, 1);
        }
        shareViewSettings = CheckButton.NewWithLabel("Share View settings across charts");
        shareViewSettings.SetActive(current.ShareViewSettings);
        displayGrid.Attach(shareViewSettings, 0, displayRows.Length, 2, 1);
        followGameChart = CheckButton.NewWithLabel("Automatically swap charts to follow Chartroom at Sea");
        followGameChart.SetActive(current.FollowGameChart);
        displayGrid.Attach(followGameChart, 0, displayRows.Length + 1, 2, 1);
        followDesktopChart = CheckButton.NewWithLabel("Automatically swap mobile devices to follow desktop");
        followDesktopChart.SetActive(current.FollowDesktopChart);
        displayGrid.Attach(followDesktopChart, 0, displayRows.Length + 2, 2, 1);
        displayFrame.SetChild(displayGrid);
        generalBox.Append(displayFrame);

        var toolsFrame = Frame.New("Tools");
        var pointsRow = Box.New(Orientation.Horizontal, 12);
        pointsRow.SetMarginTop(8);
        pointsRow.SetMarginBottom(8);
        pointsRow.SetMarginStart(10);
        pointsRow.SetMarginEnd(10);
        searchPoints = MakeDropDown(AppSettings.CompassPoints.Select(n => n.ToString()).ToArray(),
            Array.IndexOf(AppSettings.CompassPoints, current.SearchPoints));
        pointsRow.Append(Label.New("Compass points"));
        pointsRow.Append(searchPoints);
        toolsFrame.SetChild(pointsRow);
        generalBox.Append(toolsFrame);

        var navFrame = Frame.New("Voyage Recorder");
        var navBox = Box.New(Orientation.Vertical, 6);
        navBox.SetMarginTop(8);
        navBox.SetMarginBottom(8);
        navBox.SetMarginStart(10);
        navBox.SetMarginEnd(10);
        clearReachedAreas = CheckButton.NewWithLabel("Clear search areas and rough areas for places you reach");
        clearReachedAreas.SetActive(current.ClearReachedAreas);
        navBox.Append(clearReachedAreas);
        dimUnselectedSameType = CheckButton.NewWithLabel("Dim unselected items of the same type");
        dimUnselectedSameType.SetActive(current.DimUnselectedSameType);
        navBox.Append(dimUnselectedSameType);
        var dimRow = Box.New(Orientation.Horizontal, 8);
        dimRow.Append(Label.New("Dimmed item opacity (%)"));
        dimUnselectedOpacity = SpinButton.NewWithRange(5, 90, 5);
        dimUnselectedOpacity.SetValue(Math.Clamp(current.DimUnselectedOpacity, 5, 90));
        dimUnselectedOpacity.SetSensitive(current.DimUnselectedSameType);
        dimUnselectedSameType.OnToggled += (_, _) => dimUnselectedOpacity.SetSensitive(dimUnselectedSameType.GetActive());
        dimRow.Append(dimUnselectedOpacity);
        navBox.Append(dimRow);

        var fixRow = Box.New(Orientation.Horizontal, 8);
        limitNavigatorFixes = CheckButton.NewWithLabel("Only show this many navigator fixes per tool:");
        limitNavigatorFixes.SetActive(current.NavigatorFixLimitEnabled);
        navigatorFixLimit = SpinButton.NewWithRange(1, 50, 1);
        navigatorFixLimit.SetValue(Math.Clamp(current.NavigatorFixLimit, 1, 50));
        navigatorFixLimit.SetSensitive(current.NavigatorFixLimitEnabled);
        limitNavigatorFixes.OnToggled += (_, _) => navigatorFixLimit.SetSensitive(limitNavigatorFixes.GetActive());
        fixRow.Append(limitNavigatorFixes);
        fixRow.Append(navigatorFixLimit);
        navBox.Append(fixRow);
        navFrame.SetChild(navBox);
        generalBox.Append(navFrame);

        var updatesFrame = Frame.New("Updates");
        var updatesBox = Box.New(Orientation.Vertical, 6);
        updatesBox.SetMarginTop(8);
        updatesBox.SetMarginBottom(8);
        updatesBox.SetMarginStart(10);
        updatesBox.SetMarginEnd(10);
        checkUpdates = CheckButton.NewWithLabel("Check for updates when Chartroom starts");
        checkUpdates.SetActive(current.CheckForUpdates);
        updatesBox.Append(checkUpdates);
        updatesFrame.SetChild(updatesBox);
        generalBox.Append(updatesFrame);

        var modsFrame = Frame.New("Mods");
        var modsGrid = MakeGrid();
        var seasonsLbl = Label.New("Seasons");
        seasonsLbl.SetHalign(Align.Start);
        modsGrid.Attach(seasonsLbl, 0, 0, 1, 1);
        modsGrid.Attach(seasonCalendarDropDown, 1, 0, 1, 1);
        modsFrame.SetChild(modsGrid);
        generalBox.Append(modsFrame);

        notebook.AppendPage(WrapScroll(generalBox), Label.New("General"));

        // --- Theme tab ---
        var themeBox = Box.New(Orientation.Vertical, 10);
        themeBox.SetMarginTop(10);
        themeBox.SetMarginBottom(10);
        themeBox.SetMarginStart(10);
        themeBox.SetMarginEnd(10);

        themeDropDown = MakeDropDown(current.Themes.Select(c => c.Label).ToArray(),
            current.Themes.ToList().FindIndex(c => c.Id == current.Theme));
        appearanceDropDown = MakeDropDown(current.Appearances.Select(c => c.Label).ToArray(),
            current.Appearances.ToList().FindIndex(c => c.Id == current.Appearance));
        paperTextureDropDown = MakeDropDown(current.PaperTextures.Select(c => c.Label).ToArray(),
            current.PaperTextures.ToList().FindIndex(c => c.Id == current.PaperTexture));
        themeDropDown.OnNotify += (_, args) => { if (args.Pspec.GetName() == "selected") { RefreshColorRows(); ApplyNow(); } };
        appearanceDropDown.OnNotify += (_, args) => { if (args.Pspec.GetName() == "selected") { RefreshColorRows(); ApplyNow(); } };
        paperTextureDropDown.OnNotify += (_, args) => { if (args.Pspec.GetName() == "selected") ApplyNow(); };
        sharpCorners = CheckButton.NewWithLabel("Sharp corners");
        sharpCorners.SetActive(current.SharpCorners);
        sharpCorners.OnToggled += (_, _) => ApplyNow();

        var lookFrame = Frame.New("Look");
        var lookGrid = MakeGrid();
        (string Label, Widget Control)[] lookRows =
        [
            ("Theme", themeDropDown),
            ("Light or dark", appearanceDropDown),
            ("Paper texture", paperTextureDropDown)
        ];
        for (int i = 0; i < lookRows.Length; i++)
        {
            var lbl = Label.New(lookRows[i].Label);
            lbl.SetHalign(Align.Start);
            lookGrid.Attach(lbl, 0, i, 1, 1);
            lookGrid.Attach(lookRows[i].Control, 1, i, 1, 1);
        }
        lookGrid.Attach(sharpCorners, 0, lookRows.Length, 2, 1);
        lookFrame.SetChild(lookGrid);
        themeBox.Append(lookFrame);

        var uiSlots = current.ColorSlots.Where(s => s.Group == "ui").ToList();
        var markSlots = current.ColorSlots.Where(s => s.Group != "ui").ToList();
        if (uiSlots.Count > 0) themeBox.Append(MakeColorFrame("UI and chart colours", uiSlots));
        if (markSlots.Count > 0) themeBox.Append(MakeColorFrame("Chart mark colours", markSlots));

        resetThemeColors = Button.NewWithLabel("Reset colors for this theme");
        resetThemeColors.SetHalign(Align.Start);
        resetThemeColors.OnClicked += (_, _) =>
        {
            customColors.Remove(ActivePaletteKey());
            RefreshColorRows();
            ApplyNow();
        };
        if (current.ColorSlots.Count > 0) themeBox.Append(resetThemeColors);

        notebook.AppendPage(WrapScroll(themeBox), Label.New("Theme"));

        // --- Shortcuts tab ---
        var shortcutsBox = Box.New(Orientation.Vertical, 10);
        shortcutsBox.SetMarginTop(10);
        shortcutsBox.SetMarginBottom(10);
        shortcutsBox.SetMarginStart(10);
        shortcutsBox.SetMarginEnd(10);

        var shortcutsFrame = Frame.New("Tool shortcuts");
        var shortcutsGrid = MakeGrid();
        int half = (current.Tools.Count + 1) / 2;
        for (int row = 0; row < half; row++)
        {
            AttachShortcut(shortcutsGrid, current.Tools[row], 0, row);
            int rightIndex = row + half;
            if (rightIndex < current.Tools.Count) AttachShortcut(shortcutsGrid, current.Tools[rightIndex], 2, row);
        }
        shortcutError = Label.New("");
        shortcutError.SetHalign(Align.Start);
        shortcutError.SetVisible(false);
        shortcutsGrid.Attach(shortcutError, 0, half, 4, 1);
        var restore = Button.NewWithLabel("Restore defaults");
        restore.OnClicked += (_, _) =>
        {
            loading = true;
            try
            {
                foreach (var (tool, entry) in shortcutEntries)
                {
                    string key = defaults.FirstOrDefault(d => d.Mode == tool.Mode)?.Key ?? tool.Key;
                    entry.SetText(key.ToUpperInvariant());
                }
            }
            finally { loading = false; }
            ApplyNow();
        };
        shortcutsGrid.Attach(restore, 0, half + 1, 4, 1);
        shortcutsFrame.SetChild(shortcutsGrid);
        shortcutsBox.Append(shortcutsFrame);

        notebook.AppendPage(WrapScroll(shortcutsBox), Label.New("Shortcuts"));

        root.Append(notebook);

        // Action buttons
        var actions = Box.New(Orientation.Horizontal, 8);
        actions.SetHalign(Align.End);
        var closeButton = Button.NewWithLabel("Close");
        closeButton.OnClicked += (_, _) => window.Close();
        actions.Append(closeButton);
        root.Append(actions);

        interfaceSizeDropDown.OnNotify += (_, args) => { if (args.Pspec.GetName() == "selected") ApplyNow(); };
        iconSizeDropDown.OnNotify += (_, args) => { if (args.Pspec.GetName() == "selected") ApplyNow(); };
        seasonCalendarDropDown.OnNotify += (_, args) => { if (args.Pspec.GetName() == "selected") ApplyNow(); };
        searchPoints.OnNotify += (_, args) => { if (args.Pspec.GetName() == "selected") ApplyNow(); };
        shareViewSettings.OnToggled += (_, _) => ApplyNow();
        followGameChart.OnToggled += (_, _) => ApplyNow();
        followDesktopChart.OnToggled += (_, _) => ApplyNow();
        clearReachedAreas.OnToggled += (_, _) => ApplyNow();
        dimUnselectedSameType.OnToggled += (_, _) => ApplyNow();
        dimUnselectedOpacity.OnValueChanged += (_, _) => ApplyNow();
        limitNavigatorFixes.OnToggled += (_, _) => ApplyNow();
        navigatorFixLimit.OnValueChanged += (_, _) => ApplyNow();
        checkUpdates.OnToggled += (_, _) => ApplyNow();

        window.SetChild(root);
        RefreshColorRows();
        loading = false;
    }

    public void Present() => window.Present();

    private static ScrolledWindow WrapScroll(Widget child)
    {
        var scroll = ScrolledWindow.New();
        scroll.SetPolicy(PolicyType.Never, PolicyType.Automatic);
        scroll.SetVexpand(true);
        scroll.SetChild(child);
        return scroll;
    }

    private static Grid MakeGrid()
    {
        var grid = Grid.New();
        grid.SetColumnSpacing(12);
        grid.SetRowSpacing(6);
        grid.SetMarginTop(8);
        grid.SetMarginBottom(8);
        grid.SetMarginStart(10);
        grid.SetMarginEnd(10);
        return grid;
    }

    private void AttachShortcut(Grid grid, ToolShortcut tool, int col, int row)
    {
        var label = Label.New(tool.Label);
        label.SetHalign(Align.Start);
        var entry = Entry.New();
        entry.SetText(tool.Key.ToUpperInvariant());
        entry.SetMaxLength(1);
        entry.SetWidthChars(3);
        entry.SetMaxWidthChars(3);
        entry.SetAlignment(0.5f);
        entry.OnChanged += (_, _) => ApplyNow();
        shortcutEntries.Add((tool, entry));
        grid.Attach(label, col, row, 1, 1);
        grid.Attach(entry, col + 1, row, 1, 1);
    }

    private Frame MakeColorFrame(string title, IReadOnlyList<ColorSlot> slots)
    {
        var frame = Frame.New(title);
        var grid = MakeGrid();
        for (int i = 0; i < slots.Count; i++)
        {
            var slot = slots[i];
            var label = Label.New(slot.Label);
            label.SetHalign(Align.Start);
            label.SetHexpand(true);
            var hexEntry = Entry.New();
            hexEntry.SetMaxLength(7);
            hexEntry.SetWidthChars(9);
            var reset = Button.NewWithLabel("Reset");

            hexEntry.OnChanged += (_, _) =>
            {
                if (refreshingColors) return;
                string text = (hexEntry.GetText() ?? "").Trim().ToLowerInvariant();
                if (!IsHex(text)) return;
                string key = ActivePaletteKey();
                if (string.Equals(text, DefaultSlotHex(key, slot.Id), StringComparison.OrdinalIgnoreCase))
                {
                    if (customColors.TryGetValue(key, out var existing))
                    {
                        existing.Remove(slot.Id);
                        if (existing.Count == 0) customColors.Remove(key);
                    }
                }
                else
                {
                    if (!customColors.TryGetValue(key, out var map))
                    {
                        map = new Dictionary<string, string>(StringComparer.Ordinal);
                        customColors[key] = map;
                    }
                    map[slot.Id] = text;
                }
                UpdateResetSensitivity();
                ApplyNow();
            };

            reset.OnClicked += (_, _) =>
            {
                string key = ActivePaletteKey();
                if (customColors.TryGetValue(key, out var map))
                {
                    map.Remove(slot.Id);
                    if (map.Count == 0) customColors.Remove(key);
                }
                RefreshColorRows();
                ApplyNow();
            };

            colorRows.Add(new ColorRow(slot, hexEntry, reset));
            grid.Attach(label, 0, i, 1, 1);
            grid.Attach(hexEntry, 1, i, 1, 1);
            grid.Attach(reset, 2, i, 1, 1);
        }
        frame.SetChild(grid);
        return frame;
    }

    private void RefreshColorRows()
    {
        refreshingColors = true;
        try
        {
            string key = ActivePaletteKey();
            foreach (var row in colorRows)
                row.HexEntry.SetText(CurrentSlotHex(key, row.Slot.Id));
            UpdateResetSensitivity();
        }
        finally
        {
            refreshingColors = false;
        }
    }

    private void UpdateResetSensitivity()
    {
        string key = ActivePaletteKey();
        customColors.TryGetValue(key, out var overrides);
        foreach (var row in colorRows)
            row.ResetButton.SetSensitive(overrides != null && overrides.ContainsKey(row.Slot.Id));
        resetThemeColors.SetSensitive(overrides != null && overrides.Count > 0);
    }

    private string ActivePaletteKey()
    {
        string themeId = SelectedId(current.Themes, themeDropDown, current.Theme);
        string appearanceId = SelectedId(current.Appearances, appearanceDropDown, current.Appearance);
        string mode = appearanceId == "light" ? "light" : appearanceId == "dark" ? "dark" : (current.Dark ? "dark" : "light");
        return $"{themeId}:{mode}";
    }

    private string DefaultSlotHex(string key, string slotId) =>
        current.ThemeDefaults.TryGetValue(key, out var map) && map.TryGetValue(slotId, out var hex) ? hex : "#808080";

    private string CurrentSlotHex(string key, string slotId) =>
        customColors.TryGetValue(key, out var map) && map.TryGetValue(slotId, out var hex) ? hex : DefaultSlotHex(key, slotId);

    private static bool IsHex(string text)
    {
        if (text.Length != 7 || text[0] != '#') return false;
        for (int i = 1; i < 7; i++)
        {
            char c = text[i];
            if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
        }
        return true;
    }

    private static DropDown MakeDropDown(string[] labels, int selectedIndex)
    {
        var dropDown = DropDown.NewFromStrings(labels.Length > 0 ? labels : [""]);
        if (selectedIndex >= 0 && selectedIndex < labels.Length)
            dropDown.SetSelected((uint)selectedIndex);
        return dropDown;
    }

    private static string SelectedId(IReadOnlyList<SettingChoice> choices, DropDown dd, string fallback)
    {
        int idx = (int)dd.GetSelected();
        return idx >= 0 && idx < choices.Count ? choices[idx].Id : fallback;
    }

    private void ApplyNow()
    {
        if (loading) return;
        var tools = shortcutEntries
            .Select(item => item.Tool with { Key = (item.Entry.GetText() ?? "").Trim().ToLowerInvariant() })
            .ToList();

        if (AppSettings.ShortcutProblem(tools) is { } problem)
        {
            shortcutError.SetText(problem);
            shortcutError.SetVisible(true);
            return;
        }
        shortcutError.SetVisible(false);

        int sizeIdx = (int)interfaceSizeDropDown.GetSelected();
        int interfaceSize = sizeIdx >= 0 && sizeIdx < AppSettings.InterfaceSizes.Length
            ? AppSettings.InterfaceSizes[sizeIdx]
            : current.InterfaceSize;

        var snapshot = customColors
            .Where(entry => entry.Value.Count > 0)
            .ToDictionary(entry => entry.Key, entry => new Dictionary<string, string>(entry.Value, StringComparer.Ordinal), StringComparer.Ordinal);

        var updated = new AppSettings(
            tools,
            checkUpdates.GetActive(),
            interfaceSize,
            SelectedId(current.Themes, themeDropDown, current.Theme),
            SelectedId(current.Appearances, appearanceDropDown, current.Appearance))
        {
            Themes = current.Themes,
            Appearances = current.Appearances,
            PaperTexture = SelectedId(current.PaperTextures, paperTextureDropDown, current.PaperTexture),
            SharpCorners = sharpCorners.GetActive(),
            PaperTextures = current.PaperTextures,
            ColorSlots = current.ColorSlots,
            ThemeDefaults = current.ThemeDefaults,
            CustomColors = snapshot,
            IconSize = SelectedId(current.IconSizes, iconSizeDropDown, current.IconSize),
            IconSizes = current.IconSizes,
            SeasonCalendar = SelectedId(current.SeasonCalendars, seasonCalendarDropDown, current.SeasonCalendar),
            SeasonCalendars = current.SeasonCalendars,
            Dark = current.Dark,
            ShareViewSettings = shareViewSettings.GetActive(),
            FollowGameChart = followGameChart.GetActive(),
            FollowDesktopChart = followDesktopChart.GetActive(),
            SearchPoints = AppSettings.CompassPoints[searchPoints.GetSelected()],
            ClearReachedAreas = clearReachedAreas.GetActive(),
            DimUnselectedSameType = dimUnselectedSameType.GetActive(),
            DimUnselectedOpacity = Math.Clamp(dimUnselectedOpacity.GetValueAsInt(), 5, 90),
            NavigatorFixLimitEnabled = limitNavigatorFixes.GetActive(),
            NavigatorFixLimit = Math.Clamp(navigatorFixLimit.GetValueAsInt(), 1, 50)
        };

        apply(updated);
    }
}
