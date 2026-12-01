using System.Text;

namespace SailwindChartroom.Tests;

public sealed class TrackFollowerTests
{
    private static MemoryStream File(string text) => new(Encoding.UTF8.GetBytes(text));

    [Fact]
    public void ReadsOnlyWhatWasAddedAndLeadsWithTheDay()
    {
        var (first, tail) = TrackTail.ReadNew(File("Day: 3\r\n40.1 0.5 9.5 90\r\n"), TrackTail.Start);
        Assert.Equal("Day: 3\n40.1 0.5 9.5 90\n", first);
        var (second, _) = TrackTail.ReadNew(File("Day: 3\r\n40.1 0.5 9.5 90\r\n40.2 0.6 10 92\r\n"), tail);
        Assert.Equal("Day: 3\n40.2 0.6 10 92\n", second);
    }

    [Fact]
    public void WaitsForAPartlyWrittenLine()
    {
        var (text, tail) = TrackTail.ReadNew(File("40.1 0.5 9.5 90\n40.2 0."), TrackTail.Start);
        Assert.Equal("40.1 0.5 9.5 90\n", text);
        Assert.Equal(16, tail.Offset);
        var (rest, _) = TrackTail.ReadNew(File("40.1 0.5 9.5 90\n40.2 0.6 10 92\n"), tail);
        Assert.Equal("40.2 0.6 10 92\n", rest);
    }

    [Fact]
    public void KeepsANewDayThatStartsPartWay()
    {
        var (text, tail) = TrackTail.ReadNew(File("Day: 3\n40.1 0.5 23.5 90\nDay: 4\n40.2 0.6 0.5 92\n"), TrackTail.Start);
        Assert.Equal("Day: 3\n40.1 0.5 23.5 90\nDay: 4\n40.2 0.6 0.5 92\n", text);
        Assert.Equal("Day: 4", tail.Day);
    }

    [Fact]
    public void StartsAgainWhenTheFileIsReplaced()
    {
        var (_, tail) = TrackTail.ReadNew(File("Day: 3\n40.1 0.5 9.5 90\n40.2 0.6 10 92\n"), TrackTail.Start);
        var (text, _) = TrackTail.ReadNew(File("Day: 1\n30 1 8 45\n"), tail);
        Assert.Equal("Day: 1\n30 1 8 45\n", text);
    }

    [Fact]
    public void ReportsLinesTheGameAppends()
    {
        string folder = Directory.CreateTempSubdirectory("chartroom-track-").FullName;
        string path = Path.Combine(folder, "coords_0.txt");
        try
        {
            System.IO.File.WriteAllText(path, "Day: 2\n40.1 0.5 9.5 90\n");
            var received = new List<string>();
            using var arrived = new SemaphoreSlim(0);
            using var follower = new TrackFollower(path, text => { lock (received) received.Add(text); arrived.Release(); });
            Assert.True(arrived.Wait(TimeSpan.FromSeconds(5)));
            System.IO.File.AppendAllText(path, "40.2 0.6 10 92\n");
            Assert.True(arrived.Wait(TimeSpan.FromSeconds(5)));
            lock (received) Assert.Equal(["Day: 2\n40.1 0.5 9.5 90\n", "Day: 2\n40.2 0.6 10 92\n"], received.Distinct());
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }
}

public sealed class TrackFollowerCheckTests
{
    [Fact]
    public void KeepsFollowingWhenWindowsReportsNoChanges()
    {
        string folder = Directory.CreateTempSubdirectory("chartroom-track-").FullName;
        string path = Path.Combine(folder, "slot1.jsonl");
        try
        {
            System.IO.File.WriteAllText(path, "{\"type\":\"position\",\"lat\":40.1,\"lon\":0.5}\n");
            var received = new List<string>();
            using var arrived = new SemaphoreSlim(0);
            // As behind a sync client that stops change reports: only the timed check sees the new line.
            using var follower = new TrackFollower(path, text => { lock (received) received.Add(text); arrived.Release(); },
                TimeSpan.FromMilliseconds(200), watchChanges: false);
            Assert.True(arrived.Wait(TimeSpan.FromSeconds(5)));
            System.IO.File.AppendAllText(path, "{\"type\":\"position\",\"lat\":40.2,\"lon\":0.6}\n");
            Assert.True(arrived.Wait(TimeSpan.FromSeconds(5)), "the appended line arrives without a change report");
            lock (received) Assert.Equal("{\"type\":\"position\",\"lat\":40.2,\"lon\":0.6}\n", received[1]);
        }
        finally
        {
            Directory.Delete(folder, true);
        }
    }
}

public sealed class VoyageLogsTests
{
    [Fact]
    public void ListsSlotLogsNewestFirst()
    {
        string folder = Path.Combine(Path.GetTempPath(), "chartroom-voyage-" + Guid.NewGuid());
        Directory.CreateDirectory(folder);
        try
        {
            Assert.Empty(VoyageLogs.All(folder));
            string older = Path.Combine(folder, "slot1.jsonl");
            string newer = Path.Combine(folder, "slot2.jsonl");
            string other = Path.Combine(folder, "notes.jsonl");
            foreach (string file in new[] { older, newer, other }) System.IO.File.WriteAllText(file, "{}");
            System.IO.File.SetLastWriteTimeUtc(older, DateTime.UtcNow.AddHours(-2));
            System.IO.File.SetLastWriteTimeUtc(newer, DateTime.UtcNow.AddHours(-1));
            System.IO.File.SetLastWriteTimeUtc(other, DateTime.UtcNow);
            Assert.Equal(new[] { newer, older }, VoyageLogs.All(folder).Select(file => file.FullName));
        }
        finally
        {
            Directory.Delete(folder, true);
        }
        Assert.Empty(VoyageLogs.All(folder));
    }

    [Fact]
    public void DiscoversLinuxProtonAndHeroicVoyageLogsNewestFirst()
    {
        string home = Path.Combine(Path.GetTempPath(), "chartroom-linux-voyage-" + Guid.NewGuid());
        try
        {
            string protonLogs = Path.Combine(home, ".local", "share", "Steam", "steamapps", "compatdata", "1764530", "pfx", "drive_c", "users", "steamuser", "AppData", "LocalLow", "Raw Lion Workshop", "Sailwind", "Voyage Recorder");
            string heroicLogs = Path.Combine(home, "Games", "Heroic", "Prefixes", "Sailwind", "drive_c", "users", "steamuser", "AppData", "LocalLow", "Raw Lion Workshop", "Sailwind", "Voyage Recorder");
            Directory.CreateDirectory(protonLogs);
            Directory.CreateDirectory(heroicLogs);

            string older = Path.Combine(heroicLogs, "slot1.jsonl");
            string newer = Path.Combine(protonLogs, "slot2.jsonl");
            System.IO.File.WriteAllText(older, "{}");
            System.IO.File.WriteAllText(newer, "{}");
            System.IO.File.SetLastWriteTimeUtc(older, DateTime.UtcNow.AddHours(-2));
            System.IO.File.SetLastWriteTimeUtc(newer, DateTime.UtcNow);

            var discovered = VoyageLogs.DiscoverLinux(home);
            Assert.Equal(2, discovered.Count);
            Assert.Equal(newer, discovered[0].Path);
            Assert.Equal("Steam", discovered[0].Place);
            Assert.Equal(older, discovered[1].Path);
            Assert.Equal("Sailwind", discovered[1].Place);
        }
        finally
        {
            if (Directory.Exists(home)) Directory.Delete(home, true);
        }
    }
}
