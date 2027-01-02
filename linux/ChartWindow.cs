using System.Diagnostics;
using System.Reflection;
using System.Text.Json;
using Gtk;
using SailwindChartroom.Updates;
using WebKit;

namespace SailwindChartroom.Linux;

internal sealed partial class ChartWindow
{
    private const string AppScheme = "chartroom";
    private const string AppHost = "app";
    private const string AppOrigin = "chartroom://app";
    private static bool schemeRegistered;

    private readonly Application app;
    private readonly LaunchOptions options;
    private readonly ApplicationWindow window;
    private readonly WebView webView;
    private readonly WorkspaceStore store;
    private readonly SmokeTest? smoke;

    private string WindowPath => Path.Combine(store.Folder, "window.json");
    private string LastImportFolderPath => Path.Combine(store.Folder, "last-import-folder.txt");

    private string? currentWorkspace;
    private string? pendingWorkspace;
    private uint saveTimerId;
    private bool closed;
    private TrackFollower? follower;
    private List<string> offeredLogs = [];
    private List<string> offeredImports = [];
    private string followedChartId = "";

    private static string AppVersion =>
        Assembly.GetExecutingAssembly().GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0] ?? "";

    public ChartWindow(Application app, LaunchOptions options)
    {
        this.app = app;
        this.options = options;
        store = new WorkspaceStore(options.DataDir);

        window = ApplicationWindow.New(app);
        window.SetTitle("Sailwind Chartroom");
        window.SetDefaultSize(1440, 900);
        window.SetSizeRequest(900, 560);
        RestoreWindow();

        RegisterSchemeOnce();

        var contentManager = UserContentManager.New();
        contentManager.RegisterScriptMessageHandler("chartroom", null);
        contentManager.OnScriptMessageReceived += (_, args) =>
        {
            string? text = args.Value?.ToString();
            if (!string.IsNullOrEmpty(text)) OnWebMessage(text);
        };

        // Capture uncaught page errors during smoke tests so CI surfaces them.
        if (options.IsSmoke)
        {
            var errorCapture = UserScript.New(
                """
                window.__smokeErrors = [];
                window.addEventListener("error", (e) => window.__smokeErrors.push(String(e.message || e.error || e)));
                window.addEventListener("unhandledrejection", (e) => window.__smokeErrors.push(String(e.reason && e.reason.stack || e.reason || e)));
                """,
                UserContentInjectedFrames.AllFrames,
                UserScriptInjectionTime.Start,
                null,
                null);
            contentManager.AddScript(errorCapture);
        }

        webView = WebView.NewWithProperties([
            new GObject.ConstructArgument("user-content-manager", new GObject.Value(contentManager))
        ]);

        var settings = webView.GetSettings();
        settings.SetEnableDeveloperExtras(Debugger.IsAttached);

        webView.OnContextMenu += (_, _) => !Debugger.IsAttached;
        webView.OnCreate += (_, _) => null!;
        webView.OnDecidePolicy += OnDecidePolicy;

        window.SetChild(webView);

        if (options.IsSmoke)
        {
            smoke = new SmokeTest(options, webView, AppVersion, () => FlushSave(), () => app.Quit());
        }

        window.OnCloseRequest += (_, _) =>
        {
            closed = true;
            StopLan();
            follower?.Dispose();
            follower = null;
            FlushSave();
            SaveWindow();
            return false;
        };

        var loaded = store.Load();
        currentWorkspace = loaded.Workspace;
        foreach (string warning in loaded.Warnings)
        {
            if (smoke is not null) smoke.Warnings.Add(warning);
            else ShowAlert("Sailwind Chartroom", warning);
        }

        if (!options.IsSmoke) StartDevices();
        webView.LoadUri($"{AppOrigin}/index.html");
    }

    public void Present() => window.Present();

    private static void RegisterSchemeOnce()
    {
        if (schemeRegistered) return;
        schemeRegistered = true;

        var context = WebContext.GetDefault();
        var security = context.GetSecurityManager();
        security.RegisterUriSchemeAsSecure(AppScheme);
        security.RegisterUriSchemeAsCorsEnabled(AppScheme);
        context.RegisterUriScheme(AppScheme, ServeEmbeddedFile);
    }

    private static void ServeEmbeddedFile(URISchemeRequest request)
    {
        string path = request.GetPath() ?? "/index.html";
        if (string.IsNullOrEmpty(path) || path == "/") path = "/index.html";
        using var stream = WebResources.Open(path);
        if (stream is null)
        {
            var empty = Gio.MemoryInputStream.NewFromBytes(GLib.Bytes.New([]));
            var notFound = URISchemeResponse.New(empty, 0);
            notFound.SetStatus(404, "Not Found");
            notFound.SetContentType("text/plain; charset=utf-8");
            request.FinishWithResponse(notFound);
            return;
        }

        using var ms = new MemoryStream();
        stream.CopyTo(ms);
        byte[] bytes = ms.ToArray();
        string contentType = WebResources.ContentType(path);
        var input = Gio.MemoryInputStream.NewFromBytes(GLib.Bytes.New(bytes));
        var response = URISchemeResponse.New(input, bytes.Length);
        response.SetStatus(200, "OK");
        var headers = Soup.MessageHeaders.New(Soup.MessageHeadersType.Response);
        headers.Append("Content-Type", contentType);
        headers.Append("Cache-Control", "no-store");
        headers.Append("Content-Security-Policy", WebResources.ContentSecurityPolicy);
        headers.Append("X-Content-Type-Options", "nosniff");
        response.SetHttpHeaders(headers);
        response.SetContentType(contentType);
        request.FinishWithResponse(response);
    }

    private bool OnDecidePolicy(WebView sender, WebView.DecidePolicySignalArgs args)
    {
        if (args.DecisionType == PolicyDecisionType.NewWindowAction)
        {
            args.Decision.Ignore();
            return true;
        }
        if (args.DecisionType == PolicyDecisionType.NavigationAction && args.Decision is NavigationPolicyDecision nav)
        {
            string? uri = nav.GetNavigationAction()?.GetRequest()?.GetUri();
            if (uri is null || !IsAppUri(uri))
            {
                args.Decision.Ignore();
                return true;
            }
        }
        return false;
    }

    private static bool IsAppUri(string uri) =>
        Uri.TryCreate(uri, UriKind.Absolute, out var parsed)
        && parsed.Scheme == AppScheme
        && parsed.Authority == AppHost;

    private void OnWebMessage(string json)
    {
        var message = HostMessage.Parse(json);
        switch (message)
        {
            case HostMessage.Ready:
                using (var workspace = currentWorkspace is null ? null : JsonDocument.Parse(currentWorkspace))
                {
                    Post(new
                    {
                        type = "init",
                        platform = "linux",
                        workspace = workspace?.RootElement,
                        dataFolder = store.Folder,
                        version = AppVersion,
                        textScale = 100,
                        liveTrack = true,
                        devices = !options.IsSmoke,
                        exportWithLink = true,
                        importFilePicker = true
                    });
                }
                if (follower is not null) Post(new { type = "track-following", name = follower.FileName, chartId = followedChartId, resumed = true });
                ReplayDevices();
                smoke?.PageIsReady();
                break;

            case HostMessage.Save save:
                currentWorkspace = save.Workspace;
                pendingWorkspace = save.Workspace;
                ScheduleSave();
                break;

            case HostMessage.Pin:
                // Wayland compositors own always-on-top via the titlebar menu; report unpinned gracefully.
                Post(new { type = "pinned", value = false });
                break;

            case HostMessage.OpenFolder:
                _ = OpenPathAsync(store.Folder);
                break;

            case HostMessage.CheckUpdates:
                _ = CheckUpdatesAsync();
                break;

            case HostMessage.InstallUpdate:
            case HostMessage.OpenReleases:
                _ = OpenUrlAsync(ProjectLinks.LatestReleasePage);
                break;

            case HostMessage.CancelUpdate:
                break;

            case HostMessage.OpenLink link:
                _ = OpenUrlAsync(link.Url);
                break;

            case HostMessage.OpenSettings open:
                ShowSettings(open);
                break;

            case HostMessage.SetZoom zoom:
                webView.SetZoomLevel(zoom.Factor);
                break;

            case HostMessage.SetAppearance appearance:
                if (Gtk.Settings.GetDefault() is { } gtkSettings) gtkSettings.GtkApplicationPreferDarkTheme = appearance.Dark;
                break;

            case HostMessage.ExportFile export:
                _ = SaveExportAsync(export);
                break;

            case HostMessage.PickImportFile pick:
                _ = PickImportFileAsync(pick);
                break;

            case HostMessage.FollowTrack follow:
                _ = ChooseTrackAsync(follow);
                break;

            case HostMessage.StopTrack:
                StopFollowing();
                break;

            case HostMessage.CopyText copy:
                window.GetDisplay()?.GetClipboard()?.SetText(copy.Contents);
                break;

            case HostMessage.DevicesOpen or HostMessage.DevicesEnable or HostMessage.DevicesGameEnable or HostMessage.DevicesPair or HostMessage.DevicesPairStop
                or HostMessage.DevicesRename or HostMessage.DevicesRemove or HostMessage.SyncSend or HostMessage.SyncBroadcast:
                HandleDevicesMessage(message!);
                break;
        }
    }

    private void ShowSettings(HostMessage.OpenSettings open)
    {
        var dialog = new SettingsWindow(window, open.Settings, open.Defaults, applied => Post(new
        {
            type = "settings-changed",
            settings = new
            {
                shortcuts = applied.Tools.ToDictionary(tool => tool.Mode, tool => tool.Key),
                checkForUpdates = applied.CheckForUpdates,
                searchPoints = applied.SearchPoints,
                clearReachedAreas = applied.ClearReachedAreas,
                navigatorFixLimitEnabled = applied.NavigatorFixLimitEnabled,
                navigatorFixLimit = applied.NavigatorFixLimit,
                shareViewSettings = applied.ShareViewSettings,
                followGameChart = applied.FollowGameChart,
                followDesktopChart = applied.FollowDesktopChart,
                interfaceSize = applied.InterfaceSize,
                theme = applied.Theme,
                appearance = applied.Appearance,
                paperTexture = applied.PaperTexture,
                sharpCorners = applied.SharpCorners,
                customColors = applied.CustomColors,
                iconSize = applied.IconSize,
                seasonCalendar = applied.SeasonCalendar,
                dimUnselectedSameType = applied.DimUnselectedSameType,
                dimUnselectedOpacity = applied.DimUnselectedOpacity
            }
        }));
        dialog.Present();
    }

    private async Task CheckUpdatesAsync()
    {
        var releases = await UpdateChecker.GetReleasesAsync(CancellationToken.None);
        if (closed) return;
        if (releases is null)
        {
            Post(new { type = "updates", ok = false });
            return;
        }
        var newer = UpdateChecker.NewerThan(releases, AppVersion);
        Post(new
        {
            type = "updates",
            ok = true,
            current = AppVersion,
            newer = newer.Select(Describe),
            all = releases.Select(Describe)
        });
    }

    private static object Describe(GitHubRelease release) =>
        new { version = UpdateChecker.DisplayVersion(release.Tag), notes = release.Notes, installable = false };

    private void Post(object message)
    {
        if (closed) return;
        string json = JsonSerializer.Serialize(message);
        _ = webView.EvaluateJavascriptAsync($"(() => {{ if (window.chartroomReceive) window.chartroomReceive({json}); return true; }})()");
    }

    private void ScheduleSave()
    {
        if (saveTimerId != 0)
        {
            GLib.Functions.SourceRemove(saveTimerId);
            saveTimerId = 0;
        }
        saveTimerId = GLib.Functions.TimeoutAdd(0, 400, () =>
        {
            saveTimerId = 0;
            FlushSave();
            return false;
        });
    }

    private bool FlushSave()
    {
        if (saveTimerId != 0)
        {
            GLib.Functions.SourceRemove(saveTimerId);
            saveTimerId = 0;
        }
        if (pendingWorkspace is null) return true;
        try
        {
            store.Save(pendingWorkspace);
            pendingWorkspace = null;
            if (smoke is not null) smoke.Saves++;
            Post(new { type = "saved", ok = true });
            return true;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            Post(new { type = "saved", ok = false, error = error.Message });
            return false;
        }
    }

    private async Task ChooseTrackAsync(HostMessage.FollowTrack follow)
    {
        if (follow.Log is int index)
        {
            if (index < offeredLogs.Count) StartFollowing(offeredLogs[index], follow.ChartId);
            return;
        }
        if (!follow.Pick)
        {
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            var discovered = VoyageLogs.DiscoverLinux(home);
            offeredLogs = discovered.Select(item => item.Path).ToList();
            if (discovered.Count > 0)
            {
                var logs = discovered.Select((item, id) => new
                {
                    id,
                    name = item.Name,
                    place = item.Place,
                    modified = item.ModifiedUtc.ToString("o")
                });
                Post(new { type = "track-choices", chartId = follow.ChartId, logs });
                return;
            }
        }

        var dialog = FileDialog.New();
        dialog.SetTitle("Follow a recording");
        dialog.SetModal(true);
        var filters = Gio.ListStore.New(FileFilter.GetGType());
        filters.Append(MakeFilter("Recordings", "*.jsonl", "coords_*.txt"));
        filters.Append(MakeFilter("Voyage Recorder logs", "*.jsonl"));
        filters.Append(MakeFilter("Coordinate Viewer files", "coords_*.txt"));
        filters.Append(MakeFilter("All files", "*"));
        dialog.SetFilters(filters);

        try
        {
            var file = await dialog.OpenAsync(window);
            if (file?.GetPath() is { Length: > 0 } path) StartFollowing(path, follow.ChartId);
        }
        catch
        {
            // User canceled the dialog.
        }
    }

    private async Task PickImportFileAsync(HostMessage.PickImportFile request)
    {
        if (request.File is int index)
        {
            if (index < offeredImports.Count) SendImportFile(offeredImports[index]);
            return;
        }
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var lastFolder = ReadLastImportFolder();
        if (!request.Pick)
        {
            var discovered = ScrambledSeasFolder.DiscoverImportFilesLinux(home, lastFolder);
            offeredImports = discovered.Select(item => item.Path).ToList();
            if (discovered.Count > 0)
            {
                var files = discovered.Select((item, id) => new
                {
                    id,
                    name = item.Name,
                    place = item.Place,
                    modified = item.ModifiedUtc.ToString("o")
                });
                Post(new { type = "import-choices", files });
                return;
            }
        }

        var dialog = FileDialog.New();
        dialog.SetTitle("Import chart, map or Scrambled Seas world");
        dialog.SetModal(true);
        var filters = Gio.ListStore.New(FileFilter.GetGType());
        filters.Append(MakeFilter("Charts and Scrambled Seas worlds", "*.xml", "*.json"));
        filters.Append(MakeFilter("Scrambled Seas worlds", "*.xml"));
        filters.Append(MakeFilter("Chartroom files", "*.json"));
        filters.Append(MakeFilter("All files", "*"));
        dialog.SetFilters(filters);

        string? initialDir = lastFolder is not null && Directory.Exists(lastFolder)
            ? lastFolder
            : ScrambledSeasFolder.FindLinux(home);
        if (initialDir is not null && Directory.Exists(initialDir))
        {
            dialog.SetInitialFolder(Gio.Functions.FileNewForPath(initialDir));
        }

        try
        {
            var file = await dialog.OpenAsync(window);
            if (file?.GetPath() is not { Length: > 0 } path) return;
            if (Path.GetDirectoryName(path) is { Length: > 0 } pickedFolder) WriteLastImportFolder(pickedFolder);
            SendImportFile(path);
        }
        catch
        {
            // User canceled the dialog.
        }
    }

    private void SendImportFile(string path)
    {
        try
        {
            var info = new FileInfo(path);
            if (info.Length > 50 * 1024 * 1024)
            {
                ShowAlert("Sailwind Chartroom", "That file is too large to import.");
                return;
            }
            Post(new { type = "import-file", name = info.Name, contents = File.ReadAllText(path) });
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException)
        {
            ShowAlert("Sailwind Chartroom", $"Chartroom could not read that file:\n{error.Message}");
        }
    }

    private async Task SaveExportAsync(HostMessage.ExportFile export)
    {
        string fileName = Path.GetFileName(export.Name);
        string? targetPath;

        if (options.ExportDir is not null)
        {
            Directory.CreateDirectory(options.ExportDir);
            targetPath = Path.Combine(options.ExportDir, fileName);
        }
        else
        {
            var dialog = FileDialog.New();
            dialog.SetTitle("Save file");
            dialog.SetInitialName(fileName);
            dialog.SetModal(true);
            string ext = Path.GetExtension(fileName);
            if (!string.IsNullOrEmpty(ext))
            {
                var filters = Gio.ListStore.New(FileFilter.GetGType());
                filters.Append(MakeFilter($"{ext.TrimStart('.').ToUpperInvariant()} file", $"*{ext}"));
                filters.Append(MakeFilter("All files", "*"));
                dialog.SetFilters(filters);
            }
            try
            {
                var file = await dialog.SaveAsync(window);
                targetPath = file?.GetPath();
            }
            catch
            {
                targetPath = null;
            }
        }

        if (string.IsNullOrEmpty(targetPath))
        {
            Post(new { type = "export-result", id = export.Id, saved = false, opened = false });
            return;
        }

        try
        {
            if (export.Name.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
                File.WriteAllBytes(targetPath, Convert.FromBase64String(export.Contents));
            else File.WriteAllText(targetPath, export.Contents);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or FormatException)
        {
            ShowAlert("Sailwind Chartroom", $"The file could not be saved:\n{error.Message}");
            Post(new { type = "export-result", id = export.Id, saved = false, opened = false });
            return;
        }

        if (export.Reveal && options.ExportDir is null)
        {
            await RevealFileAsync(targetPath);
        }
        bool opened = false;
        if (export.OpenUrl is { } url && options.ExportDir is null)
        {
            opened = await OpenUrlAsync(url);
        }
        Post(new { type = "export-result", id = export.Id, saved = true, opened });
    }

    private void StartFollowing(string path, string chartId)
    {
        StopFollowing();
        try
        {
            TrackFollower? created = null;
            created = new TrackFollower(path, text => PostFromFollower(() => created, text));
            follower = created;
            followedChartId = chartId;
            Post(new { type = "track-following", name = follower.FileName, chartId, resumed = false });
            TellDevicesFollowing();
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException)
        {
            ShowAlert("Sailwind Chartroom", $"Chartroom could not follow that file:\n{error.Message}");
        }
    }

    private void PostFromFollower(Func<TrackFollower?> source, string text)
    {
        if (closed) return;
        OnMainThread(() =>
        {
            if (source() is { } sender && ReferenceEquals(sender, follower))
            {
                Post(new { type = "track-lines", text });
            }
        });
    }

    private void StopFollowing()
    {
        if (follower is null) return;
        follower.Dispose();
        follower = null;
        Post(new { type = "track-stopped" });
        TellDevicesFollowing();
    }

    private void OnMainThread(Action action)
    {
        if (closed) return;
        GLib.Functions.IdleAdd(0, () =>
        {
            if (!closed) action();
            return false;
        });
    }

    private void ShowAlert(string title, string detail)
    {
        var alert = AlertDialog.NewWithProperties([
            new GObject.ConstructArgument("message", new GObject.Value(title)),
            new GObject.ConstructArgument("detail", new GObject.Value(detail)),
            new GObject.ConstructArgument("modal", new GObject.Value(true))
        ]);
        alert.Show(window);
    }

    private async Task<bool> OpenUrlAsync(string url)
    {
        try
        {
            var launcher = UriLauncher.New(url);
            return await launcher.LaunchAsync(window);
        }
        catch
        {
            return false;
        }
    }

    private async Task OpenPathAsync(string path)
    {
        try
        {
            var launcher = FileLauncher.New(Gio.Functions.FileNewForPath(path));
            await launcher.LaunchAsync(window);
        }
        catch
        {
        }
    }

    private async Task RevealFileAsync(string path)
    {
        try
        {
            var launcher = FileLauncher.New(Gio.Functions.FileNewForPath(path));
            await launcher.OpenContainingFolderAsync(window);
        }
        catch
        {
        }
    }

    private static FileFilter MakeFilter(string name, params string[] patterns)
    {
        var filter = FileFilter.New();
        filter.SetName(name);
        foreach (string pattern in patterns) filter.AddPattern(pattern);
        return filter;
    }

    private string? ReadLastImportFolder()
    {
        try
        {
            if (!File.Exists(LastImportFolderPath)) return null;
            string text = File.ReadAllText(LastImportFolderPath).Trim();
            return text.Length > 0 && Directory.Exists(text) ? text : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    private void WriteLastImportFolder(string folder)
    {
        try
        {
            Directory.CreateDirectory(store.Folder);
            File.WriteAllText(LastImportFolderPath, folder);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
        }
    }

    private void RestoreWindow()
    {
        try
        {
            var saved = JsonSerializer.Deserialize<SavedWindow>(File.ReadAllText(WindowPath));
            if (saved is null) return;
            int width = Math.Max(900, saved.Width);
            int height = Math.Max(560, saved.Height);
            window.SetDefaultSize(width, height);
            if (saved.Maximized) window.Maximize();
        }
        catch (Exception error) when (error is IOException or JsonException or UnauthorizedAccessException)
        {
        }
    }

    private void SaveWindow()
    {
        try
        {
            window.GetDefaultSize(out int width, out int height);
            if (width <= 0) width = window.GetWidth();
            if (height <= 0) height = window.GetHeight();
            var state = new SavedWindow(Math.Max(900, width), Math.Max(560, height), window.IsMaximized());
            Directory.CreateDirectory(store.Folder);
            File.WriteAllText(WindowPath, JsonSerializer.Serialize(state));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
        }
    }

    private sealed record SavedWindow(int Width, int Height, bool Maximized);
}
