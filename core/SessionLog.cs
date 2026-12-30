using System.Text;
using System.Text.RegularExpressions;

namespace SailwindChartroom;

/// <summary>
/// Lightweight per-session diagnostic log for the Windows desktop host.
/// Keeps the five most recent session logs, caps each file at 256 KB, redacts user profile paths,
/// and never throws so logging failures can never block startup or normal use.
/// </summary>
internal sealed partial class SessionLog
{
    public const int MaxSessions = 5;
    public const int MaxBytes = 256 * 1024;
    private const string TruncatedNotice = "... [log size limit reached]\n";

    private readonly object gate = new();
    private readonly string userProfile;
    private readonly string userName;
    private int bytesWritten;
    private bool truncated;
    private bool disabled;

    public string Folder { get; }
    public string FilePath { get; }

    public SessionLog(string? folder = null, string? userProfile = null, string? userName = null, DateTime? startedAt = null, int? processId = null)
    {
        Folder = folder ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Sailwind Chartroom", "Logs");
        this.userProfile = userProfile ?? Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        this.userName = userName ?? Environment.UserName;
        DateTime stamp = startedAt ?? DateTime.Now;
        int pid = processId ?? Environment.ProcessId;
        FilePath = Path.Combine(Folder, $"chartroom-{stamp:yyyyMMdd-HHmmss-fff}-{pid}.log");
        Initialize();
    }

    private void Initialize()
    {
        try
        {
            Directory.CreateDirectory(Folder);
            PruneOldSessions();
        }
        catch
        {
            disabled = true;
        }
    }

    private void PruneOldSessions()
    {
        var existing = new DirectoryInfo(Folder)
            .GetFiles("chartroom-*.log")
            .OrderByDescending(file => file.Name, StringComparer.Ordinal)
            .ToList();
        // Reserve one slot for the current session so at most MaxSessions files remain.
        for (int i = MaxSessions - 1; i < existing.Count; i++)
        {
            try { existing[i].Delete(); }
            catch { }
        }
    }

    public void Info(string message) => Write("INFO", message);
    public void Warn(string message) => Write("WARN", message);

    public void Error(string message, Exception? error = null)
    {
        if (error is null)
        {
            Write("ERROR", message);
            return;
        }
        var details = new StringBuilder();
        details.Append(message);
        details.Append(": ");
        AppendException(details, error, 0);
        Write("ERROR", details.ToString());
    }

    private static void AppendException(StringBuilder details, Exception error, int depth)
    {
        if (depth > 4) return;
        details.Append(error.GetType().FullName);
        if (!string.IsNullOrWhiteSpace(error.Message))
        {
            details.Append(": ");
            details.Append(error.Message);
        }
        if (!string.IsNullOrWhiteSpace(error.StackTrace))
        {
            details.AppendLine();
            details.Append(error.StackTrace);
        }
        if (error is AggregateException aggregate && aggregate.InnerExceptions.Count > 0)
        {
            foreach (var inner in aggregate.InnerExceptions)
            {
                details.AppendLine();
                details.Append("---> ");
                AppendException(details, inner, depth + 1);
            }
            return;
        }
        if (error.InnerException is not null)
        {
            details.AppendLine();
            details.Append("---> ");
            AppendException(details, error.InnerException, depth + 1);
        }
    }

    private void Write(string level, string message)
    {
        if (disabled || truncated) return;
        lock (gate)
        {
            if (disabled || truncated) return;
            try
            {
                string clean = Redact(message, userProfile, userName).Replace("\r\n", "\n").Replace("\r", "\n");
                string line = $"{DateTime.Now:HH:mm:ss} [{level}] {clean}\n";
                byte[] payload = Encoding.UTF8.GetBytes(line);
                int noticeBytes = Encoding.UTF8.GetByteCount(TruncatedNotice);
                if (bytesWritten + payload.Length > MaxBytes - noticeBytes)
                {
                    truncated = true;
                    File.AppendAllText(FilePath, TruncatedNotice, Encoding.UTF8);
                    bytesWritten += noticeBytes;
                    return;
                }
                File.AppendAllText(FilePath, line, Encoding.UTF8);
                bytesWritten += payload.Length;
            }
            catch
            {
                disabled = true;
            }
        }
    }

    public static string Redact(string text, string? userProfile = null, string? userName = null)
    {
        if (string.IsNullOrEmpty(text)) return "";
        string result = text;
        string profile = (userProfile ?? Environment.GetFolderPath(Environment.SpecialFolder.UserProfile)).TrimEnd('\\', '/');
        if (profile.Length > 0)
        {
            result = result.Replace(profile, "%USERPROFILE%", StringComparison.OrdinalIgnoreCase);
            string slashProfile = profile.Replace('\\', '/');
            if (!slashProfile.Equals(profile, StringComparison.OrdinalIgnoreCase))
            {
                result = result.Replace(slashProfile, "%USERPROFILE%", StringComparison.OrdinalIgnoreCase);
            }
        }
        result = WindowsUserPath().Replace(result, "$1<user>");
        string name = userName ?? Environment.UserName;
        if (name.Length >= 3)
        {
            result = result.Replace($"\\{name}\\", "\\<user>\\", StringComparison.OrdinalIgnoreCase);
            result = result.Replace($"/{name}/", "/<user>/", StringComparison.OrdinalIgnoreCase);
        }
        return result;
    }

    [GeneratedRegex(@"([\\/]+Users[\\/]+)[^\\/\s""':;,\)\]]+", RegexOptions.IgnoreCase)]
    private static partial Regex WindowsUserPath();
}
