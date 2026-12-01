namespace SailwindChartroom.Linux;

/// <summary>Command-line options, mainly for automated smoke tests.</summary>
internal sealed record LaunchOptions(
    string DataDir,
    string? ExportDir,
    string? SmokeScript,
    string? SmokeReport)
{
    public bool IsSmoke => !string.IsNullOrWhiteSpace(SmokeScript) && !string.IsNullOrWhiteSpace(SmokeReport);

    public static LaunchOptions Parse(string[] args)
    {
        string? dataDir = null;
        string? exportDir = null;
        string? smokeScript = null;
        string? smokeReport = null;

        for (int i = 0; i < args.Length; i++)
        {
            string? Next() => i + 1 < args.Length ? args[++i] : null;
            switch (args[i])
            {
                case "--data-dir": dataDir = Next(); break;
                case "--export-dir": exportDir = Next(); break;
                case "--smoke-script": smokeScript = Next(); break;
                case "--smoke-report": smokeReport = Next(); break;
            }
        }

        string resolvedDataDir = !string.IsNullOrWhiteSpace(dataDir)
            ? Path.GetFullPath(dataDir)
            : DefaultDataDir();

        return new LaunchOptions(
            resolvedDataDir,
            string.IsNullOrWhiteSpace(exportDir) ? null : Path.GetFullPath(exportDir),
            string.IsNullOrWhiteSpace(smokeScript) ? null : Path.GetFullPath(smokeScript),
            string.IsNullOrWhiteSpace(smokeReport) ? null : Path.GetFullPath(smokeReport));
    }

    public static string DefaultDataDir()
    {
        string? xdgDataHome = Environment.GetEnvironmentVariable("XDG_DATA_HOME");
        if (!string.IsNullOrWhiteSpace(xdgDataHome))
        {
            return Path.Combine(xdgDataHome, "Sailwind Chartroom");
        }
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        return Path.Combine(home, ".local", "share", "Sailwind Chartroom");
    }
}
