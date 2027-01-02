using System.Runtime.InteropServices;

namespace SailwindChartroom;

/// <summary>A tabbed, scrollable, instant-apply Windows settings window in the app's colours.</summary>
internal sealed class SettingsForm : Form
{
    // The window follows the page's light or dark mode.
    private sealed record Colours(Color Back, Color Field, Color Ink, Color Muted, Color Line, Color Hover, Color Accent, Color Danger);
    private static readonly Colours DarkColours = new(
        Color.FromArgb(21, 36, 42), Color.FromArgb(16, 28, 33), Color.FromArgb(232, 223, 200),
        Color.FromArgb(148, 162, 160), Color.FromArgb(62, 78, 82), Color.FromArgb(27, 45, 52),
        Color.FromArgb(230, 173, 85), Color.FromArgb(233, 120, 99));
    private static readonly Colours LightColours = new(
        Color.FromArgb(243, 243, 243), Color.White, Color.FromArgb(28, 28, 28),
        Color.FromArgb(115, 115, 115), Color.FromArgb(173, 173, 173), Color.FromArgb(229, 229, 229),
        Color.FromArgb(154, 100, 16), Color.FromArgb(184, 67, 44));

    private sealed record ColorRow(ColorSlot Slot, System.Windows.Forms.Button Swatch, Label HexLabel, System.Windows.Forms.Button ResetButton);

    private Colours colours;
    private bool dark;
    private bool loading = true;
    private int activeTab;
    private readonly IReadOnlyList<ToolShortcut> defaults;
    private readonly List<(ToolShortcut Tool, TextBox Box)> shortcutBoxes = [];
    private readonly List<ColorRow> colorRows = [];
    private readonly List<System.Windows.Forms.Button> tabButtons = [];
    private readonly List<Panel> tabPages = [];
    private readonly Dictionary<string, Dictionary<string, string>> customColors = new(StringComparer.Ordinal);
    private readonly Panel tabBar = new() { Dock = DockStyle.Top, Height = 36 };
    private readonly Panel pageHost = new() { Dock = DockStyle.Fill, Padding = new Padding(0, 6, 0, 0) };
    private readonly ComboBox searchPoints = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 90 };
    private readonly ComboBox rightClickTool = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly ComboBox toolbarPosition = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly CheckBox routeShowGameClock = new() { Text = "Show Game clock % on Route panel", AutoSize = true };
    private readonly CheckBox routeShowCircumnavigation = new() { Text = "Show Circumnavigation on Route panel", AutoSize = true };
    private readonly CheckBox routeShowSailMaster = new() { Text = "Show Copy for SailMaster on Route panel", AutoSize = true };
    private readonly CheckBox dimUnselectedSameType = new() { Text = "Dim unselected items of the same type", AutoSize = true };
    private readonly TrackBar dimUnselectedOpacity = new() { Minimum = 5, Maximum = 90, TickFrequency = 5, SmallChange = 5, LargeChange = 10, Width = 170, AutoSize = false, Height = 26 };
    private readonly Label dimUnselectedOpacityValue = new() { AutoSize = true, Margin = new Padding(6, 5, 0, 0) };
    private readonly ComboBox theme = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly ComboBox appearance = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly ComboBox paperTexture = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly CheckBox sharpCorners = new() { Text = "Sharp corners", AutoSize = true, Margin = new Padding(0, 6, 0, 2) };
    private readonly ComboBox interfaceSize = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly ComboBox iconSize = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly ComboBox seasonCalendar = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 190 };
    private readonly CheckBox checkUpdates = new() { Text = "Check for updates when Chartroom starts", AutoSize = true };
    private readonly CheckBox shareViewSettings = new() { Text = "Share View settings across charts (except navigation and maps)", AutoSize = true };
    private readonly CheckBox followGameChart = new() { Text = "Automatically swap charts to follow Chartroom at Sea", AutoSize = true };
    private readonly CheckBox followDesktopChart = new() { Text = "Automatically swap mobile devices to follow desktop", AutoSize = true };
    private readonly CheckBox clearReachedAreas = new() { Text = "Clear search areas and rough areas for places you reach", AutoSize = true };
    private readonly CheckBox limitNavigatorFixes = new() { Text = "Only show this many navigator fixes per tool:", AutoSize = true };
    private readonly NumericUpDown navigatorFixLimit = new() { Minimum = 1, Maximum = 50, Width = 58, BorderStyle = BorderStyle.FixedSingle };
    private readonly Label shortcutError = new() { AutoSize = true, Margin = new Padding(0, 6, 0, 0), Visible = false };
    private readonly System.Windows.Forms.Button resetThemeColors;
    private readonly AppSettings current;
    private readonly Action<AppSettings> apply;

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            // WS_EX_COMPOSITED eliminates WinForms child-control repaint flicker during resize and tab switches.
            cp.ExStyle |= 0x02000000;
            return cp;
        }
    }

    /// <param name="apply">Receives updated settings immediately as the player changes them.</param>
    internal SettingsForm(AppSettings current, IReadOnlyList<ToolShortcut> defaults, int windowsTextScale, Action<AppSettings> apply)
    {
        this.current = current;
        this.defaults = defaults;
        this.apply = apply;
        foreach (var (key, map) in current.CustomColors)
            customColors[key] = new Dictionary<string, string>(map, StringComparer.Ordinal);

        dark = current.Dark;
        colours = dark ? DarkColours : LightColours;
        DoubleBuffered = true;
        Text = "Settings";
        Font = new Font("Segoe UI", 9f);
        AutoScaleDimensions = new SizeF(96f, 96f);
        AutoScaleMode = AutoScaleMode.Dpi;
        FormBorderStyle = FormBorderStyle.Sizable;
        MaximizeBox = false;
        MinimizeBox = false;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.CenterParent;
        ClientSize = new Size(520, 560);
        MinimumSize = new Size(440, 360);
        Padding = new Padding(12, 8, 12, 12);
        BackColor = colours.Back;
        ForeColor = colours.Ink;

        // --- General tab ---
        Fill(interfaceSize, AppSettings.InterfaceSizes.Select(size => size == 0 ? $"Match Windows ({windowsTextScale}%)" : $"{size}%"), Array.IndexOf(AppSettings.InterfaceSizes, current.InterfaceSize));
        Fill(iconSize, current.IconSizes.Select(choice => choice.Label), current.IconSizes.ToList().FindIndex(choice => choice.Id == current.IconSize));
        var display = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        foreach (var (label, control) in new (string, Control)[] { ("Text and interface size", interfaceSize), ("Default icon size", iconSize) })
        {
            display.Controls.Add(new Label { Text = label, AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 12, 3) });
            display.Controls.Add(control);
        }
        shareViewSettings.Checked = current.ShareViewSettings;
        display.Controls.Add(shareViewSettings);
        display.SetColumnSpan(shareViewSettings, 2);
        followGameChart.Checked = current.FollowGameChart;
        display.Controls.Add(followGameChart);
        display.SetColumnSpan(followGameChart, 2);
        followDesktopChart.Checked = current.FollowDesktopChart;
        display.Controls.Add(followDesktopChart);
        display.SetColumnSpan(followDesktopChart, 2);

        var tools = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        Fill(searchPoints, AppSettings.CompassPoints.Select(n => n.ToString()), Array.IndexOf(AppSettings.CompassPoints, current.SearchPoints));
        tools.Controls.Add(new Label { Text = "Compass points", AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 12, 3) });
        tools.Controls.Add(searchPoints);
        if (current.RightClickTools.Count > 0)
        {
            Fill(rightClickTool, current.RightClickTools.Select(choice => choice.Label), current.RightClickTools.ToList().FindIndex(choice => choice.Id == current.RightClickTool));
            tools.Controls.Add(new Label { Text = "Right-click tool", AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 12, 3) });
            tools.Controls.Add(rightClickTool);
        }
        if (current.ToolbarPositions.Count > 0)
        {
            Fill(toolbarPosition, current.ToolbarPositions.Select(choice => choice.Label), current.ToolbarPositions.ToList().FindIndex(choice => choice.Id == current.ToolbarPosition));
            tools.Controls.Add(new Label { Text = "Tool bar", AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 12, 3) });
            tools.Controls.Add(toolbarPosition);
        }

        dimUnselectedSameType.Checked = current.DimUnselectedSameType;
        dimUnselectedOpacity.Value = Math.Clamp(current.DimUnselectedOpacity, 5, 90);
        dimUnselectedOpacity.Enabled = dimUnselectedSameType.Checked;
        dimUnselectedOpacityValue.Text = $"{dimUnselectedOpacity.Value}%";
        var dimOpacityRow = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0, 4, 0, 0) };
        dimOpacityRow.Controls.Add(new Label { Text = "Dimmed item opacity", AutoSize = true, Margin = new Padding(0, 5, 8, 0) });
        dimOpacityRow.Controls.Add(dimUnselectedOpacity);
        dimOpacityRow.Controls.Add(dimUnselectedOpacityValue);
        var selectionSection = new TableLayoutPanel { ColumnCount = 1, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        selectionSection.Controls.Add(dimUnselectedSameType);
        selectionSection.Controls.Add(dimOpacityRow);

        routeShowGameClock.Checked = current.RouteShowGameClock;
        routeShowCircumnavigation.Checked = current.RouteShowCircumnavigation;
        routeShowSailMaster.Checked = current.RouteShowSailMaster;
        var routePanelSection = new TableLayoutPanel { ColumnCount = 1, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        routePanelSection.Controls.Add(routeShowGameClock);
        routePanelSection.Controls.Add(routeShowCircumnavigation);
        routePanelSection.Controls.Add(routeShowSailMaster);

        Fill(seasonCalendar, current.SeasonCalendars.Select(choice => choice.Label), current.SeasonCalendars.ToList().FindIndex(choice => choice.Id == current.SeasonCalendar));
        var mods = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        mods.Controls.Add(new Label { Text = "Seasons", AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 12, 3) });
        mods.Controls.Add(seasonCalendar);

        clearReachedAreas.Checked = current.ClearReachedAreas;
        limitNavigatorFixes.Checked = current.NavigatorFixLimitEnabled;
        navigatorFixLimit.Value = Math.Clamp(current.NavigatorFixLimit, 1, 50);
        navigatorFixLimit.Enabled = limitNavigatorFixes.Checked;
        navigatorFixLimit.BackColor = colours.Field;
        navigatorFixLimit.ForeColor = colours.Ink;
        limitNavigatorFixes.CheckedChanged += (_, _) =>
        {
            navigatorFixLimit.Enabled = limitNavigatorFixes.Checked;
            ApplyNow();
        };
        var fixLimitRow = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = new Padding(0, 4, 0, 0) };
        fixLimitRow.Controls.Add(limitNavigatorFixes);
        fixLimitRow.Controls.Add(navigatorFixLimit);
        var recorder = new TableLayoutPanel { ColumnCount = 1, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        recorder.Controls.Add(clearReachedAreas);
        recorder.Controls.Add(fixLimitRow);

        checkUpdates.Checked = current.CheckForUpdates;
        var updates = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        updates.Controls.Add(checkUpdates);

        var generalStack = Stack(
            Section("Display", display),
            Section("Updates", updates));
        var navigationStack = Stack(
            Section("Tools", tools),
            Section("Selection", selectionSection),
            Section("Route panel", routePanelSection),
            Section("Voyage Recorder", recorder),
            Section("Integrations", mods));

        // --- Theme tab ---
        Fill(theme, current.Themes.Select(choice => choice.Label), current.Themes.ToList().FindIndex(choice => choice.Id == current.Theme));
        Fill(appearance, current.Appearances.Select(choice => choice.Label), current.Appearances.ToList().FindIndex(choice => choice.Id == current.Appearance));
        Fill(paperTexture, current.PaperTextures.Select(choice => choice.Label), current.PaperTextures.ToList().FindIndex(choice => choice.Id == current.PaperTexture));
        sharpCorners.Checked = current.SharpCorners;

        var look = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        foreach (var (label, control) in new (string, Control)[] { ("Theme", theme), ("Light or dark", appearance), ("Paper texture", paperTexture) })
        {
            look.Controls.Add(new Label { Text = label, AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 12, 3) });
            look.Controls.Add(control);
        }
        look.Controls.Add(sharpCorners);
        look.SetColumnSpan(sharpCorners, 2);

        var uiSlots = current.ColorSlots.Where(slot => slot.Group == "ui").ToList();
        var markSlots = current.ColorSlots.Where(slot => slot.Group != "ui").ToList();
        resetThemeColors = MakeButton("Reset colors for this theme");
        resetThemeColors.AutoSize = true;
        resetThemeColors.AutoSizeMode = AutoSizeMode.GrowAndShrink;
        resetThemeColors.Padding = new Padding(10, 3, 10, 3);
        resetThemeColors.Margin = new Padding(0, 4, 0, 8);
        resetThemeColors.Click += (_, _) =>
        {
            customColors.Remove(ActivePaletteKey());
            RefreshColorRows();
            ApplyNow();
        };

        var themeControls = new List<Control> { Section("Look", look) };
        if (uiSlots.Count > 0) themeControls.Add(Section("UI and chart colours", BuildColorGrid(uiSlots)));
        if (markSlots.Count > 0) themeControls.Add(Section("Chart mark colours", BuildColorGrid(markSlots)));
        if (current.ColorSlots.Count > 0) themeControls.Add(resetThemeColors);
        var themeStack = Stack(themeControls.ToArray());

        // --- Shortcuts tab ---
        var shortcuts = new TableLayoutPanel { ColumnCount = 4, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        shortcuts.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        shortcuts.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        shortcuts.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        shortcuts.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        int half = (current.Tools.Count + 1) / 2;
        for (int row = 0; row < half; row++)
        {
            AddShortcutCell(shortcuts, current.Tools[row], 0, row, rightPad: 18);
            int rightIndex = row + half;
            if (rightIndex < current.Tools.Count) AddShortcutCell(shortcuts, current.Tools[rightIndex], 2, row, rightPad: 0);
        }
        shortcutError.ForeColor = colours.Danger;
        shortcuts.Controls.Add(shortcutError, 0, half);
        shortcuts.SetColumnSpan(shortcutError, 4);
        var restore = MakeButton("Restore defaults");
        restore.Margin = new Padding(0, 8, 0, 0);
        restore.Click += (_, _) =>
        {
            loading = true;
            try
            {
                foreach (var (tool, box) in shortcutBoxes)
                    box.Text = defaults.FirstOrDefault(entry => entry.Mode == tool.Mode)?.Key.ToUpperInvariant() ?? box.Text;
            }
            finally { loading = false; }
            ApplyNow();
        };
        shortcuts.Controls.Add(restore, 0, half + 1);
        shortcuts.SetColumnSpan(restore, 4);
        var shortcutsStack = Stack(Section("Tool shortcuts", shortcuts));

        // --- Custom flat tab bar + scrollable pages ---
        tabBar.BackColor = colours.Back;
        tabBar.Paint += (_, e) =>
        {
            using var pen = new Pen(colours.Line, 1f);
            e.Graphics.DrawLine(pen, 0, tabBar.Height - 1, tabBar.Width, tabBar.Height - 1);
        };
        var tabRow = new FlowLayoutPanel { Dock = DockStyle.Fill, WrapContents = false, BackColor = colours.Back, Padding = new Padding(0), Margin = new Padding(0) };
        tabBar.Controls.Add(tabRow);

        AddTab(tabRow, "General", generalStack);
        AddTab(tabRow, "Navigation", navigationStack);
        AddTab(tabRow, "Theme", themeStack);
        AddTab(tabRow, "Shortcuts", shortcutsStack);
        SelectTab(0);

        // --- Footer ---
        var close = MakeButton("Close", primary: true);
        close.Click += (_, _) => Close();
        CancelButton = close;
        var buttons = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, Padding = new Padding(0, 8, 0, 0), BackColor = colours.Back };
        buttons.Controls.Add(close);

        Controls.Add(pageHost);
        Controls.Add(tabBar);
        Controls.Add(buttons);

        // --- Instant-apply event wiring ---
        interfaceSize.SelectedIndexChanged += (_, _) => ApplyNow();
        iconSize.SelectedIndexChanged += (_, _) => ApplyNow();
        seasonCalendar.SelectedIndexChanged += (_, _) => ApplyNow();
        searchPoints.SelectedIndexChanged += (_, _) => ApplyNow();
        rightClickTool.SelectedIndexChanged += (_, _) => ApplyNow();
        toolbarPosition.SelectedIndexChanged += (_, _) => ApplyNow();
        routeShowGameClock.CheckedChanged += (_, _) => ApplyNow();
        routeShowCircumnavigation.CheckedChanged += (_, _) => ApplyNow();
        routeShowSailMaster.CheckedChanged += (_, _) => ApplyNow();
        dimUnselectedSameType.CheckedChanged += (_, _) =>
        {
            dimUnselectedOpacity.Enabled = dimUnselectedSameType.Checked;
            ApplyNow();
        };
        dimUnselectedOpacity.ValueChanged += (_, _) =>
        {
            dimUnselectedOpacityValue.Text = $"{dimUnselectedOpacity.Value}%";
            ApplyNow();
        };
        shareViewSettings.CheckedChanged += (_, _) => ApplyNow();
        followGameChart.CheckedChanged += (_, _) => ApplyNow();
        followDesktopChart.CheckedChanged += (_, _) => ApplyNow();
        clearReachedAreas.CheckedChanged += (_, _) => ApplyNow();
        navigatorFixLimit.ValueChanged += (_, _) => ApplyNow();
        checkUpdates.CheckedChanged += (_, _) => ApplyNow();
        theme.SelectedIndexChanged += (_, _) => { RefreshColorRows(); ApplyNow(); };
        appearance.SelectedIndexChanged += (_, _) => { RefreshColorRows(); ApplyNow(); };
        paperTexture.SelectedIndexChanged += (_, _) => ApplyNow();
        sharpCorners.CheckedChanged += (_, _) => ApplyNow();

        RefreshColorRows();
        loading = false;
    }

    protected override void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        var working = Screen.FromControl(Owner ?? this).WorkingArea;
        int maxH = Math.Max(360, (int)(working.Height * 0.86));
        int maxW = Math.Max(440, (int)(working.Width * 0.86));
        if (Height > maxH) Height = maxH;
        if (Width > maxW) Width = maxW;
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        UseDarkTitleBar(Handle, dark);
        ApplyControlThemes(this);
    }

    /// <summary>Recolours the open window, for example when light or dark changes.</summary>
    internal void UseAppearance(bool useDark)
    {
        if (useDark == dark) return;
        dark = useDark;
        colours = dark ? DarkColours : LightColours;
        BackColor = colours.Back;
        ForeColor = colours.Ink;
        Recolour(this);
        shortcutError.ForeColor = colours.Danger;
        UpdateTabStyles();
        RefreshColorRows();
        if (IsHandleCreated)
        {
            UseDarkTitleBar(Handle, dark);
            ApplyControlThemes(this);
        }
        Invalidate(true);
    }

    private void ApplyControlThemes(Control parent)
    {
        string themeName = dark ? "DarkMode_Explorer" : "Explorer";
        foreach (Control control in parent.Controls)
        {
            if (control is Panel { AutoScroll: true } or ComboBox)
            {
                if (control.IsHandleCreated) _ = SetWindowTheme(control.Handle, themeName, null);
                else control.HandleCreated += (s, e) => { if (s is Control c) _ = SetWindowTheme(c.Handle, dark ? "DarkMode_Explorer" : "Explorer", null); };
            }
            ApplyControlThemes(control);
        }
    }

    private void AddTab(FlowLayoutPanel bar, string title, Control content)
    {
        int index = tabButtons.Count;
        var button = new System.Windows.Forms.Button
        {
            Tag = "tab",
            Text = title,
            Width = 104,
            Height = 35,
            FlatStyle = FlatStyle.Flat,
            Margin = new Padding(0, 0, 4, 0),
            Cursor = Cursors.Hand
        };
        button.FlatAppearance.BorderSize = 0;
        button.Paint += (_, e) =>
        {
            if (activeTab != index) return;
            using var pen = new Pen(colours.Accent, 2f);
            e.Graphics.DrawLine(pen, 0, button.Height - 1, button.Width, button.Height - 1);
        };
        button.Click += (_, _) => SelectTab(index);
        tabButtons.Add(button);
        bar.Controls.Add(button);

        var page = new Panel
        {
            Dock = DockStyle.Fill,
            AutoScroll = true,
            BackColor = colours.Back,
            ForeColor = colours.Ink,
            Padding = new Padding(2, 6, 8, 8),
            Visible = false
        };
        page.Controls.Add(content);
        tabPages.Add(page);
        pageHost.Controls.Add(page);
    }

    private void SelectTab(int index)
    {
        activeTab = index;
        for (int i = 0; i < tabPages.Count; i++)
            tabPages[i].Visible = i == index;
        UpdateTabStyles();
    }

    private void UpdateTabStyles()
    {
        for (int i = 0; i < tabButtons.Count; i++)
        {
            bool selected = i == activeTab;
            tabButtons[i].BackColor = selected ? colours.Field : colours.Back;
            tabButtons[i].ForeColor = selected ? colours.Ink : colours.Muted;
            tabButtons[i].FlatAppearance.MouseOverBackColor = colours.Hover;
            tabButtons[i].Invalidate();
        }
        tabBar.Invalidate();
    }

    private void AddShortcutCell(TableLayoutPanel grid, ToolShortcut tool, int col, int row, int rightPad)
    {
        var box = new TextBox
        {
            Text = tool.Key.ToUpperInvariant(),
            MaxLength = 1,
            Width = 36,
            TextAlign = HorizontalAlignment.Center,
            CharacterCasing = CharacterCasing.Upper,
            BackColor = colours.Field,
            ForeColor = colours.Ink,
            BorderStyle = BorderStyle.FixedSingle,
            Margin = new Padding(8, 3, rightPad, 3)
        };
        box.Enter += (_, _) => box.SelectAll();
        box.TextChanged += (_, _) => ApplyNow();
        shortcutBoxes.Add((tool, box));
        grid.Controls.Add(new Label { Text = tool.Label, UseMnemonic = false, AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 0, 3) }, col, row);
        grid.Controls.Add(box, col + 1, row);
    }

    private TableLayoutPanel BuildColorGrid(IReadOnlyList<ColorSlot> slots)
    {
        var grid = new TableLayoutPanel { ColumnCount = 4, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(6, 4, 6, 6) };
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));

        foreach (var slot in slots)
        {
            var swatch = new System.Windows.Forms.Button
            {
                Tag = "swatch",
                Width = 42,
                Height = 24,
                FlatStyle = FlatStyle.Flat,
                Margin = new Padding(8, 2, 6, 2),
                Cursor = Cursors.Hand
            };
            swatch.FlatAppearance.BorderColor = colours.Line;
            var hexLabel = new Label { AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 8, 2), Font = new Font("Consolas", 8.5f) };
            var reset = MakeButton("Reset");
            reset.MinimumSize = new Size(58, 24);
            reset.Margin = new Padding(0, 2, 0, 2);

            swatch.Click += (_, _) => PickColor(slot);
            reset.Click += (_, _) =>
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

            colorRows.Add(new ColorRow(slot, swatch, hexLabel, reset));
            grid.Controls.Add(new Label { Text = slot.Label, AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 6, 8, 2) });
            grid.Controls.Add(swatch);
            grid.Controls.Add(hexLabel);
            grid.Controls.Add(reset);
        }
        return grid;
    }

    private void PickColor(ColorSlot slot)
    {
        string key = ActivePaletteKey();
        string currentHex = CurrentSlotHex(key, slot.Id);
        using var dialog = new ColorDialog { FullOpen = true, Color = ParseHex(currentHex) };
        if (dialog.ShowDialog(this) != DialogResult.OK) return;
        string picked = FormatHex(dialog.Color);
        if (!customColors.TryGetValue(key, out var map))
        {
            map = new Dictionary<string, string>(StringComparer.Ordinal);
            customColors[key] = map;
        }
        if (string.Equals(picked, DefaultSlotHex(key, slot.Id), StringComparison.OrdinalIgnoreCase))
        {
            map.Remove(slot.Id);
            if (map.Count == 0) customColors.Remove(key);
        }
        else
        {
            map[slot.Id] = picked;
        }
        RefreshColorRows();
        ApplyNow();
    }

    private void RefreshColorRows()
    {
        string key = ActivePaletteKey();
        customColors.TryGetValue(key, out var overrides);
        foreach (var row in colorRows)
        {
            bool customized = overrides != null && overrides.ContainsKey(row.Slot.Id);
            string hex = CurrentSlotHex(key, row.Slot.Id);
            row.Swatch.BackColor = ParseHex(hex);
            row.Swatch.FlatAppearance.BorderColor = customized ? colours.Accent : colours.Line;
            row.HexLabel.Text = hex;
            row.ResetButton.Enabled = customized;
            row.ResetButton.Invalidate();
        }
        resetThemeColors.Enabled = overrides != null && overrides.Count > 0;
        resetThemeColors.Invalidate();
    }

    private string ActivePaletteKey()
    {
        string themeId = Pick(theme, current.Themes, current.Theme);
        string appearanceId = Pick(appearance, current.Appearances, current.Appearance);
        string mode = appearanceId == "light" ? "light" : appearanceId == "dark" ? "dark" : (dark ? "dark" : "light");
        return $"{themeId}:{mode}";
    }

    private string DefaultSlotHex(string key, string slotId) =>
        current.ThemeDefaults.TryGetValue(key, out var map) && map.TryGetValue(slotId, out var hex) ? hex : "#808080";

    private string CurrentSlotHex(string key, string slotId) =>
        customColors.TryGetValue(key, out var map) && map.TryGetValue(slotId, out var hex) ? hex : DefaultSlotHex(key, slotId);

    private static Color ParseHex(string hex)
    {
        try { return ColorTranslator.FromHtml(hex); }
        catch { return Color.Gray; }
    }

    private static string FormatHex(Color c) => $"#{c.R:x2}{c.G:x2}{c.B:x2}";

    private static TableLayoutPanel Stack(params Control[] items)
    {
        var panel = new TableLayoutPanel { ColumnCount = 1, AutoSize = true, Dock = DockStyle.Top };
        panel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        foreach (var item in items) panel.Controls.Add(item);
        return panel;
    }

    private void Recolour(Control parent)
    {
        foreach (Control control in parent.Controls)
        {
            if (control is System.Windows.Forms.Button b && Equals(b.Tag, "swatch"))
            {
                b.FlatAppearance.BorderColor = colours.Line;
                continue;
            }
            if (control is System.Windows.Forms.Button tb && Equals(tb.Tag, "tab")) continue;
            if (control is Label lbl && Equals(lbl.Tag, "heading"))
            {
                lbl.ForeColor = colours.Accent;
                lbl.BackColor = colours.Back;
                continue;
            }
            if (control is Panel rule && Equals(rule.Tag, "rule"))
            {
                rule.BackColor = colours.Line;
                continue;
            }
            control.ForeColor = colours.Ink;
            if (control is TextBox or ComboBox or NumericUpDown or System.Windows.Forms.Button) control.BackColor = colours.Field;
            else control.BackColor = colours.Back;
            if (control is System.Windows.Forms.Button button)
            {
                button.FlatAppearance.BorderColor = Equals(button.Tag, "primary") ? colours.Accent : colours.Line;
                button.FlatAppearance.MouseOverBackColor = colours.Hover;
            }
            Recolour(control);
        }
    }

    private void Fill(ComboBox box, IEnumerable<string> items, int selected)
    {
        box.Items.AddRange(items.Cast<object>().ToArray());
        box.SelectedIndex = box.Items.Count == 0 ? -1 : Math.Max(0, selected);
        box.BackColor = colours.Field;
        box.ForeColor = colours.Ink;
        box.FlatStyle = FlatStyle.Flat;
    }

    private static string Pick(ComboBox box, IReadOnlyList<SettingChoice> choices, string fallback) =>
        box.SelectedIndex >= 0 && box.SelectedIndex < choices.Count ? choices[box.SelectedIndex].Id : fallback;

    private void ApplyNow()
    {
        if (loading) return;
        var tools = shortcutBoxes.Select(entry => entry.Tool with { Key = entry.Box.Text.Trim().ToLowerInvariant() }).ToList();
        if (AppSettings.ShortcutProblem(tools) is { } problem)
        {
            shortcutError.Text = problem;
            shortcutError.Visible = true;
            return;
        }
        shortcutError.Visible = false;
        var snapshot = customColors
            .Where(entry => entry.Value.Count > 0)
            .ToDictionary(entry => entry.Key, entry => new Dictionary<string, string>(entry.Value, StringComparer.Ordinal), StringComparer.Ordinal);
        apply(new AppSettings(tools, checkUpdates.Checked, AppSettings.InterfaceSizes[Math.Max(0, interfaceSize.SelectedIndex)],
            Pick(theme, current.Themes, current.Theme), Pick(appearance, current.Appearances, current.Appearance))
        {
            PaperTexture = Pick(paperTexture, current.PaperTextures, current.PaperTexture),
            SharpCorners = sharpCorners.Checked,
            CustomColors = snapshot,
            SearchPoints = AppSettings.CompassPoints[Math.Max(0, searchPoints.SelectedIndex)],
            ClearReachedAreas = clearReachedAreas.Checked,
            NavigatorFixLimitEnabled = limitNavigatorFixes.Checked,
            NavigatorFixLimit = (int)navigatorFixLimit.Value,
            ShareViewSettings = shareViewSettings.Checked,
            FollowGameChart = followGameChart.Checked,
            FollowDesktopChart = followDesktopChart.Checked,
            IconSize = Pick(iconSize, current.IconSizes, current.IconSize),
            SeasonCalendar = Pick(seasonCalendar, current.SeasonCalendars, current.SeasonCalendar),
            RightClickTool = Pick(rightClickTool, current.RightClickTools, current.RightClickTool),
            ToolbarPosition = Pick(toolbarPosition, current.ToolbarPositions, current.ToolbarPosition),
            RouteShowGameClock = routeShowGameClock.Checked,
            RouteShowCircumnavigation = routeShowCircumnavigation.Checked,
            RouteShowSailMaster = routeShowSailMaster.Checked,
            DimUnselectedSameType = dimUnselectedSameType.Checked,
            DimUnselectedOpacity = dimUnselectedOpacity.Value
        });
    }

    private TableLayoutPanel Section(string title, Control content)
    {
        var section = new TableLayoutPanel { ColumnCount = 1, AutoSize = true, Dock = DockStyle.Top, Margin = new Padding(0, 0, 0, 10), Padding = new Padding(0) };
        section.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        var heading = new Label
        {
            Tag = "heading",
            Text = title,
            AutoSize = true,
            Font = new Font(Font, FontStyle.Bold),
            ForeColor = colours.Accent,
            Margin = new Padding(2, 2, 0, 3)
        };
        var rule = new Panel { Tag = "rule", Height = 1, Dock = DockStyle.Top, BackColor = colours.Line, Margin = new Padding(2, 0, 2, 4) };
        section.Controls.Add(heading);
        section.Controls.Add(rule);
        section.Controls.Add(content);
        return section;
    }

    private System.Windows.Forms.Button MakeButton(string text, bool primary = false)
    {
        var button = new System.Windows.Forms.Button
        {
            Text = text,
            Tag = primary ? "primary" : null,
            AutoSize = true,
            MinimumSize = new Size(80, 26),
            FlatStyle = FlatStyle.Flat,
            BackColor = colours.Field,
            ForeColor = colours.Ink,
            Margin = new Padding(6, 0, 0, 0)
        };
        button.FlatAppearance.BorderColor = primary ? colours.Accent : colours.Line;
        button.FlatAppearance.MouseOverBackColor = colours.Hover;
        // WinForms paints disabled Flat buttons in illegible dark grey on dark backgrounds; draw muted text cleanly.
        button.Paint += (_, e) =>
        {
            if (button.Enabled) return;
            using var bg = new SolidBrush(colours.Back);
            e.Graphics.FillRectangle(bg, 1, 1, button.Width - 2, button.Height - 2);
            TextRenderer.DrawText(e.Graphics, button.Text, button.Font, button.ClientRectangle, colours.Muted,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis);
        };
        return button;
    }

    /// <summary>Asks Windows 10 and 11 for a dark or light title bar. Older builds ignore the request.</summary>
    internal static void UseDarkTitleBar(IntPtr handle, bool dark)
    {
        int enabled = dark ? 1 : 0;
        _ = DwmSetWindowAttribute(handle, 20, ref enabled, sizeof(int));
    }

    [DllImport("dwmapi.dll")]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

    [DllImport("uxtheme.dll", CharSet = CharSet.Unicode)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int SetWindowTheme(IntPtr hWnd, string? pszSubAppName, string? pszSubIdList);
}
