using System.Text.Json;

namespace SailwindChartroom;

/// <summary>One chart tool's shortcut as the page sends it to the Settings window.</summary>
internal sealed record ToolShortcut(string Mode, string Label, string Key);

/// <summary>One choice in a Settings list, such as a theme, as the page names it.</summary>
internal sealed record SettingChoice(string Id, string Label);

/// <summary>One adjustable colour slot in the Theme tab.</summary>
internal sealed record ColorSlot(string Id, string Label, string Group);

/// <summary>What the Settings window edits. The page owns and saves these; the window only shows them.</summary>
internal sealed record AppSettings(IReadOnlyList<ToolShortcut> Tools, bool CheckForUpdates, int InterfaceSize,
    string Theme = "chartroom", string Appearance = "system")
{
    /// <summary>The theme and appearance choices the page offers, and whether the page is dark now.</summary>
    internal IReadOnlyList<SettingChoice> Themes { get; init; } = [];
    internal IReadOnlyList<SettingChoice> Appearances { get; init; } = [];
    internal string PaperTexture { get; init; } = "theme";
    internal bool SharpCorners { get; init; }
    internal IReadOnlyList<SettingChoice> PaperTextures { get; init; } = [];
    internal IReadOnlyList<ColorSlot> ColorSlots { get; init; } = [];
    internal IReadOnlyDictionary<string, Dictionary<string, string>> ThemeDefaults { get; init; } = new Dictionary<string, Dictionary<string, string>>();
    internal IReadOnlyDictionary<string, Dictionary<string, string>> CustomColors { get; init; } = new Dictionary<string, Dictionary<string, string>>();
    /// <summary>The default icon size for locations, encounters and notes, and the sizes the page offers.</summary>
    internal string IconSize { get; init; } = "normal";
    internal IReadOnlyList<SettingChoice> IconSizes { get; init; } = [];
    /// <summary>Whose calendar seasons follow, Climate's or Realistic Skies', and the calendars the page offers.</summary>
    internal string SeasonCalendar { get; init; } = "climate";
    internal IReadOnlyList<SettingChoice> SeasonCalendars { get; init; } = [];
    internal string RightClickTool { get; init; } = "";
    internal IReadOnlyList<SettingChoice> RightClickTools { get; init; } = [];
    internal string ToolbarPosition { get; init; } = "left";
    internal IReadOnlyList<SettingChoice> ToolbarPositions { get; init; } = [];
    internal bool RouteShowSailMaster { get; init; } = true;
    internal bool RouteShowGameClock { get; init; } = true;
    internal bool RouteShowCircumnavigation { get; init; } = true;
    internal bool DimUnselectedSameType { get; init; } = true;
    internal int DimUnselectedOpacity { get; init; } = 35;
    internal bool Dark { get; init; } = true;
    internal bool ShareViewSettings { get; init; }
    internal bool FollowGameChart { get; init; } = true;
    internal bool FollowDesktopChart { get; init; } = true;

    /// <summary>Whether a port reached with Voyage Recorder clears its search areas and rough areas.</summary>
    internal static readonly int[] CompassPoints = [8, 16, 32];
    internal int SearchPoints { get; init; } = 16;
    internal bool ClearReachedAreas { get; init; } = true;
    /// <summary>Opt-in limit on how many recent navigator fixes per tool are shown on the chart.</summary>
    internal bool NavigatorFixLimitEnabled { get; init; }
    internal int NavigatorFixLimit { get; init; } = 3;

    /// <summary>Interface sizes offered, in percent. 0 means follow the Windows text size.</summary>
    internal static readonly int[] InterfaceSizes = [0, 100, 125, 150, 175, 200];

    // F fits the chart and I opens the island library; neither can be reassigned.
    private static readonly Dictionary<string, string> FixedKeys = new() { ["f"] = "fit the chart", ["i"] = "open the island library" };

    internal static AppSettings? Parse(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.Object || !value.TryGetProperty("tools", out var tools) || tools.ValueKind != JsonValueKind.Array) return null;
        var list = new List<ToolShortcut>();
        foreach (var tool in tools.EnumerateArray())
        {
            string? mode = Text(tool, "mode"), label = Text(tool, "label"), key = Text(tool, "key");
            if (mode is null || label is null || key is null) return null;
            list.Add(new ToolShortcut(mode, label, key));
        }
        bool check = !value.TryGetProperty("checkForUpdates", out var flag) || flag.ValueKind != JsonValueKind.False;
        int size = value.TryGetProperty("interfaceSize", out var number) && number.TryGetInt32(out int parsed) && InterfaceSizes.Contains(parsed) ? parsed : 0;
        if (list.Count == 0) return null;
        return new AppSettings(list, check, size, Text(value, "theme") ?? "chartroom", Text(value, "appearance") ?? "system")
        {
            Themes = Choices(value, "themes"),
            Appearances = Choices(value, "appearances"),
            PaperTexture = Text(value, "paperTexture") ?? "theme",
            SharpCorners = value.TryGetProperty("sharpCorners", out var sharp) && sharp.ValueKind == JsonValueKind.True,
            PaperTextures = Choices(value, "paperTextures"),
            ColorSlots = Slots(value, "colorSlots"),
            ThemeDefaults = ColorMaps(value, "themeDefaults"),
            CustomColors = ColorMaps(value, "customColors"),
            IconSize = Text(value, "iconSize") ?? "normal",
            IconSizes = Choices(value, "iconSizes"),
            SeasonCalendar = Text(value, "seasonCalendar") ?? "climate",
            SeasonCalendars = Choices(value, "seasonCalendars"),
            RightClickTool = Text(value, "rightClickTool") ?? "",
            RightClickTools = Choices(value, "rightClickTools"),
            ToolbarPosition = Text(value, "toolbarPosition") ?? "left",
            ToolbarPositions = Choices(value, "toolbarPositions"),
            RouteShowSailMaster = !value.TryGetProperty("routeShowSailMaster", out var showSm) || showSm.ValueKind != JsonValueKind.False,
            RouteShowGameClock = !value.TryGetProperty("routeShowGameClock", out var showClock) || showClock.ValueKind != JsonValueKind.False,
            RouteShowCircumnavigation = !value.TryGetProperty("routeShowCircumnavigation", out var showCirc) || showCirc.ValueKind != JsonValueKind.False,
            DimUnselectedSameType = !value.TryGetProperty("dimUnselectedSameType", out var dimUnselected) || dimUnselected.ValueKind != JsonValueKind.False,
            DimUnselectedOpacity = value.TryGetProperty("dimUnselectedOpacity", out var dimOpacity) && dimOpacity.TryGetInt32(out int parsedDim) ? Math.Clamp(parsedDim, 5, 90) : 35,
            Dark = !value.TryGetProperty("dark", out var dark) || dark.ValueKind != JsonValueKind.False,
            ShareViewSettings = value.TryGetProperty("shareViewSettings", out var shareView) && shareView.ValueKind == JsonValueKind.True,
            FollowGameChart = !value.TryGetProperty("followGameChart", out var followGame) || followGame.ValueKind != JsonValueKind.False,
            FollowDesktopChart = !value.TryGetProperty("followDesktopChart", out var followDesktop) || followDesktop.ValueKind != JsonValueKind.False,
            SearchPoints = value.TryGetProperty("searchPoints", out var points) && points.ValueKind == JsonValueKind.Number
                && points.TryGetInt32(out int count) && CompassPoints.Contains(count) ? count : 16,
            ClearReachedAreas = !value.TryGetProperty("clearReachedAreas", out var clear) || clear.ValueKind != JsonValueKind.False,
            NavigatorFixLimitEnabled = value.TryGetProperty("navigatorFixLimitEnabled", out var limitOn) && limitOn.ValueKind == JsonValueKind.True,
            NavigatorFixLimit = value.TryGetProperty("navigatorFixLimit", out var limitVal) && limitVal.TryGetInt32(out int parsedLimit) ? Math.Clamp(parsedLimit, 1, 50) : 3
        };
    }

    private static IReadOnlyList<SettingChoice> Choices(JsonElement value, string name)
    {
        if (!value.TryGetProperty(name, out var list) || list.ValueKind != JsonValueKind.Array) return [];
        return list.EnumerateArray()
            .Select(choice => Text(choice, "id") is { } id && Text(choice, "label") is { } label ? new SettingChoice(id, label) : null)
            .OfType<SettingChoice>()
            .ToList();
    }

    private static IReadOnlyList<ColorSlot> Slots(JsonElement value, string name)
    {
        if (!value.TryGetProperty(name, out var list) || list.ValueKind != JsonValueKind.Array) return [];
        return list.EnumerateArray()
            .Select(slot => Text(slot, "id") is { } id && Text(slot, "label") is { } label
                ? new ColorSlot(id, label, Text(slot, "group") ?? "ui") : null)
            .OfType<ColorSlot>()
            .ToList();
    }

    private static Dictionary<string, Dictionary<string, string>> ColorMaps(JsonElement value, string name)
    {
        var result = new Dictionary<string, Dictionary<string, string>>(StringComparer.Ordinal);
        if (!value.TryGetProperty(name, out var obj) || obj.ValueKind != JsonValueKind.Object) return result;
        foreach (var entry in obj.EnumerateObject())
        {
            if (entry.Value.ValueKind != JsonValueKind.Object) continue;
            var map = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var slot in entry.Value.EnumerateObject())
            {
                if (slot.Value.ValueKind == JsonValueKind.String && slot.Value.GetString() is { Length: > 0 } hex)
                    map[slot.Name] = hex;
            }
            if (map.Count > 0) result[entry.Name] = map;
        }
        return result;
    }

    /// <summary>Null when every key is one letter or number, unique, and not a fixed key; otherwise what to fix.</summary>
    internal static string? ShortcutProblem(IEnumerable<ToolShortcut> tools)
    {
        var owners = new Dictionary<string, string>();
        foreach (var tool in tools)
        {
            string key = tool.Key.Trim().ToLowerInvariant();
            if (key.Length != 1 || !char.IsAsciiLetterOrDigit(key[0])) return $"Choose one letter or number for {tool.Label}.";
            if (FixedKeys.TryGetValue(key, out string? use)) return $"{key.ToUpperInvariant()} is already used to {use}.";
            if (owners.TryGetValue(key, out string? other)) return $"{other} and {tool.Label} can't share {key.ToUpperInvariant()}.";
            owners[key] = tool.Label;
        }
        return null;
    }

    private static string? Text(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}
