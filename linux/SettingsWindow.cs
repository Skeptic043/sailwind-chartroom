using Gtk;

namespace SailwindChartroom.Linux;

/// <summary>Native GTK4 Settings dialog mirroring desktop/SettingsForm.cs and SettingsRules.cs.</summary>
internal sealed class SettingsWindow
{
    private readonly Window window;
    private readonly AppSettings current;
    private readonly IReadOnlyList<ToolShortcut> defaults;
    private readonly Action<AppSettings> apply;
    private readonly List<(ToolShortcut Tool, Entry Entry)> shortcutEntries = [];
    private readonly DropDown searchPoints;
    private readonly DropDown themeDropDown;
    private readonly DropDown appearanceDropDown;
    private readonly DropDown interfaceSizeDropDown;
    private readonly DropDown iconSizeDropDown;
    private readonly DropDown seasonCalendarDropDown;
    private readonly CheckButton shareViewSettings;
    private readonly CheckButton followGameChart;
    private readonly CheckButton followDesktopChart;
    private readonly CheckButton checkUpdates;
    private readonly CheckButton clearReachedAreas;
    private readonly CheckButton limitNavigatorFixes;
    private readonly SpinButton navigatorFixLimit;

    public SettingsWindow(Window parent, AppSettings current, IReadOnlyList<ToolShortcut> defaults, Action<AppSettings> apply)
    {
        this.current = current;
        this.defaults = defaults;
        this.apply = apply;

        window = Window.New();
        window.SetTitle("Settings");
        window.SetTransientFor(parent);
        window.SetModal(true);
        window.SetResizable(false);

        var root = Box.New(Orientation.Vertical, 12);
        root.SetMarginTop(14);
        root.SetMarginBottom(14);
        root.SetMarginStart(14);
        root.SetMarginEnd(14);

        var columns = Box.New(Orientation.Horizontal, 16);

        // Left column: Shortcuts
        var toolsColumn = Box.New(Orientation.Vertical, 12);
        columns.Append(toolsColumn);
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
        toolsColumn.Append(toolsFrame);

        var shortcutsFrame = Frame.New("Tool shortcuts");
        var shortcutsGrid = Grid.New();
        shortcutsGrid.SetColumnSpacing(12);
        shortcutsGrid.SetRowSpacing(6);
        shortcutsGrid.SetMarginTop(8);
        shortcutsGrid.SetMarginBottom(8);
        shortcutsGrid.SetMarginStart(10);
        shortcutsGrid.SetMarginEnd(10);

        int row = 0;
        foreach (var tool in current.Tools)
        {
            var label = Label.New(tool.Label);
            label.SetHalign(Align.Start);
            var entry = Entry.New();
            entry.SetText(tool.Key.ToUpperInvariant());
            entry.SetMaxLength(1);
            entry.SetWidthChars(3);
            entry.SetMaxWidthChars(3);
            entry.SetAlignment(0.5f);
            shortcutEntries.Add((tool, entry));
            shortcutsGrid.Attach(label, 0, row, 1, 1);
            shortcutsGrid.Attach(entry, 1, row, 1, 1);
            row++;
        }

        var restore = Button.NewWithLabel("Restore defaults");
        restore.OnClicked += (_, _) =>
        {
            foreach (var (tool, entry) in shortcutEntries)
            {
                string key = defaults.FirstOrDefault(d => d.Mode == tool.Mode)?.Key ?? tool.Key;
                entry.SetText(key.ToUpperInvariant());
            }
        };
        shortcutsGrid.Attach(restore, 0, row, 2, 1);
        shortcutsFrame.SetChild(shortcutsGrid);
        toolsColumn.Append(shortcutsFrame);

        // Right column: Display, Updates, Navigation
        var rightCol = Box.New(Orientation.Vertical, 10);

        themeDropDown = MakeDropDown(current.Themes.Select(c => c.Label).ToArray(),
            current.Themes.ToList().FindIndex(c => c.Id == current.Theme));
        appearanceDropDown = MakeDropDown(current.Appearances.Select(c => c.Label).ToArray(),
            current.Appearances.ToList().FindIndex(c => c.Id == current.Appearance));
        interfaceSizeDropDown = MakeDropDown(
            AppSettings.InterfaceSizes.Select(size => size == 0 ? "Default (100%)" : $"{size}%").ToArray(),
            Array.IndexOf(AppSettings.InterfaceSizes, current.InterfaceSize));
        iconSizeDropDown = MakeDropDown(current.IconSizes.Select(c => c.Label).ToArray(),
            current.IconSizes.ToList().FindIndex(c => c.Id == current.IconSize));
        seasonCalendarDropDown = MakeDropDown(current.SeasonCalendars.Select(c => c.Label).ToArray(),
            current.SeasonCalendars.ToList().FindIndex(c => c.Id == current.SeasonCalendar));

        var displayFrame = Frame.New("Display");
        var displayGrid = Grid.New();
        displayGrid.SetColumnSpacing(12);
        displayGrid.SetRowSpacing(6);
        displayGrid.SetMarginTop(8);
        displayGrid.SetMarginBottom(8);
        displayGrid.SetMarginStart(10);
        displayGrid.SetMarginEnd(10);

        (string Label, Widget Control)[] displayRows =
        [
            ("Theme", themeDropDown),
            ("Light or dark", appearanceDropDown),
            ("Text and interface size", interfaceSizeDropDown),
            ("Default icon size", iconSizeDropDown),
            ("Seasons", seasonCalendarDropDown)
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
        rightCol.Append(displayFrame);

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
        rightCol.Append(updatesFrame);

        var navFrame = Frame.New("Navigation");
        var navBox = Box.New(Orientation.Vertical, 6);
        navBox.SetMarginTop(8);
        navBox.SetMarginBottom(8);
        navBox.SetMarginStart(10);
        navBox.SetMarginEnd(10);
        clearReachedAreas = CheckButton.NewWithLabel("Clear search areas and rough areas for places you reach");
        clearReachedAreas.SetActive(current.ClearReachedAreas);
        navBox.Append(clearReachedAreas);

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
        rightCol.Append(navFrame);

        columns.Append(rightCol);
        root.Append(columns);

        // Action buttons
        var actions = Box.New(Orientation.Horizontal, 8);
        actions.SetHalign(Align.End);
        var okButton = Button.NewWithLabel("OK");
        var cancelButton = Button.NewWithLabel("Cancel");
        var applyButton = Button.NewWithLabel("Apply");

        okButton.OnClicked += (_, _) => { if (TryApply()) window.Close(); };
        cancelButton.OnClicked += (_, _) => window.Close();
        applyButton.OnClicked += (_, _) => TryApply();

        actions.Append(okButton);
        actions.Append(cancelButton);
        actions.Append(applyButton);
        root.Append(actions);

        window.SetChild(root);
    }

    public void Present() => window.Present();

    private static DropDown MakeDropDown(string[] labels, int selectedIndex)
    {
        var dropDown = DropDown.NewFromStrings(labels.Length > 0 ? labels : [""]);
        if (selectedIndex >= 0 && selectedIndex < labels.Length)
        {
            dropDown.SetSelected((uint)selectedIndex);
        }
        return dropDown;
    }

    private bool TryApply()
    {
        var tools = shortcutEntries
            .Select(item => item.Tool with { Key = (item.Entry.GetText() ?? "").Trim().ToLowerInvariant() })
            .ToList();

        if (AppSettings.ShortcutProblem(tools) is { } problem)
        {
            var alert = AlertDialog.NewWithProperties([
                new GObject.ConstructArgument("message", new GObject.Value("Settings")),
                new GObject.ConstructArgument("detail", new GObject.Value(problem)),
                new GObject.ConstructArgument("modal", new GObject.Value(true))
            ]);
            alert.Show(window);
            return false;
        }

        string SelectedId(IReadOnlyList<SettingChoice> choices, DropDown dd, string fallback)
        {
            int idx = (int)dd.GetSelected();
            return idx >= 0 && idx < choices.Count ? choices[idx].Id : fallback;
        }

        int sizeIdx = (int)interfaceSizeDropDown.GetSelected();
        int interfaceSize = sizeIdx >= 0 && sizeIdx < AppSettings.InterfaceSizes.Length
            ? AppSettings.InterfaceSizes[sizeIdx]
            : current.InterfaceSize;

        var updated = new AppSettings(
            tools,
            checkUpdates.GetActive(),
            interfaceSize,
            SelectedId(current.Themes, themeDropDown, current.Theme),
            SelectedId(current.Appearances, appearanceDropDown, current.Appearance))
        {
            Themes = current.Themes,
            Appearances = current.Appearances,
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
            NavigatorFixLimitEnabled = limitNavigatorFixes.GetActive(),
            NavigatorFixLimit = Math.Clamp(navigatorFixLimit.GetValueAsInt(), 1, 50)
        };

        apply(updated);
        return true;
    }
}
