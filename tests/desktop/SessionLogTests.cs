namespace SailwindChartroom.Tests;

public sealed class SessionLogTests : IDisposable
{
    private readonly string tempDir = Path.Combine(Path.GetTempPath(), "chartroom-log-tests-" + Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        if (Directory.Exists(tempDir)) Directory.Delete(tempDir, recursive: true);
    }

    [Fact]
    public void KeepsOnlyFiveMostRecentSessions()
    {
        var baseTime = new DateTime(2026, 12, 29, 12, 0, 0);
        for (int i = 0; i < 7; i++)
        {
            var log = new SessionLog(tempDir, startedAt: baseTime.AddSeconds(i), processId: 1000 + i);
            log.Info($"session {i}");
        }

        var files = Directory.GetFiles(tempDir, "chartroom-*.log").OrderBy(Path.GetFileName, StringComparer.Ordinal).ToList();
        Assert.Equal(SessionLog.MaxSessions, files.Count);
        Assert.DoesNotContain(files, file => File.ReadAllText(file).Contains("session 0"));
        Assert.DoesNotContain(files, file => File.ReadAllText(file).Contains("session 1"));
        Assert.Contains(files, file => File.ReadAllText(file).Contains("session 6"));
    }

    [Fact]
    public void CapsSingleSessionLogAt256Kb()
    {
        var log = new SessionLog(tempDir, startedAt: new DateTime(2026, 12, 29, 12, 0, 0), processId: 2000);
        string chunk = new('a', 4096);
        for (int i = 0; i < 100; i++) log.Info(chunk);

        var info = new FileInfo(log.FilePath);
        Assert.True(info.Exists);
        Assert.True(info.Length <= SessionLog.MaxBytes);
        Assert.Contains("log size limit reached", File.ReadAllText(log.FilePath));
    }

    [Fact]
    public void RedactsUserProfileAndUsernames()
    {
        string input = @"Failed to read C:\Users\Alice\AppData\Roaming\Sailwind Chartroom\workspace.json and /Users/Bob/file.txt";
        string redacted = SessionLog.Redact(input, userProfile: @"C:\Users\Alice", userName: "Alice");

        Assert.DoesNotContain("Alice", redacted, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Bob", redacted, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("%USERPROFILE%", redacted);
        Assert.Contains("/Users/<user>/file.txt", redacted);
    }

    [Fact]
    public void NeverThrowsWhenFolderIsUnusable()
    {
        Directory.CreateDirectory(tempDir);
        string blocker = Path.Combine(tempDir, "not-a-folder");
        File.WriteAllText(blocker, "x");

        var log = new SessionLog(blocker);
        log.Info("should not throw");
        log.Error("also safe", new InvalidOperationException("boom"));
    }
}
