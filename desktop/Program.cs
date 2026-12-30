using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;

namespace SailwindChartroom;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        var log = new SessionLog();
        log.Info($"Sailwind Chartroom {AppVersion()}");
        log.Info($"{DescribeOs()} {RuntimeInformation.OSArchitecture.ToString().ToLowerInvariant()}");

        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) =>
        {
            log.Error("Unhandled UI thread exception", e.Exception);
            ShowUnexpectedError(log, e.Exception);
        };
        AppDomain.CurrentDomain.UnhandledException += (_, e) =>
        {
            if (e.ExceptionObject is Exception error) log.Error("Unhandled application exception", error);
            else log.Error($"Unhandled application error: {e.ExceptionObject}");
        };
        TaskScheduler.UnobservedTaskException += (_, e) =>
        {
            log.Error("Unobserved background task exception", e.Exception);
            e.SetObserved();
        };

        string stage = "finishing an update";
        try
        {
            log.Info("Starting update cleanup");
            Updates.UpdateInstaller.WaitForUpdatingProcess();
            Updates.UpdateInstaller.CleanUpAtStartup();

            stage = "initializing Windows application settings";
            ApplicationConfiguration.Initialize();

            stage = "creating the main window";
            log.Info("Creating main window");
            using var form = new MainForm(log);

            stage = "running the application";
            Application.Run(form);
        }
        catch (Exception error)
        {
            log.Error($"Fatal error while {stage}", error);
            ShowStartupFailure(log, stage, error);
        }
    }

    internal static string AppVersion() =>
        Assembly.GetExecutingAssembly().GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0] ?? "";

    private static string DescribeOs()
    {
        var version = Environment.OSVersion.Version;
        if (OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22000)) return $"Windows 11 (build {version.Build})";
        if (OperatingSystem.IsWindowsVersionAtLeast(10)) return $"Windows 10 (build {version.Build})";
        return $"Windows {version}";
    }

    internal static void OpenLogsFolder(SessionLog log)
    {
        try
        {
            Directory.CreateDirectory(log.Folder);
            Process.Start(new ProcessStartInfo("explorer.exe", $"\"{log.Folder}\"") { UseShellExecute = true })?.Dispose();
        }
        catch (Exception error)
        {
            log.Error("Could not open logs folder", error);
        }
    }

    internal static void ShowStartupFailure(SessionLog log, string stage, Exception error, IWin32Window? owner = null)
    {
        try
        {
            var openLogs = new TaskDialogButton("Open logs folder");
            var close = new TaskDialogButton("Close");
            var page = new TaskDialogPage
            {
                Caption = "Sailwind Chartroom",
                Heading = "Chartroom could not start",
                Text = $"Startup failed while {stage}.\n\n{SessionLog.Redact(error.Message)}\n\nDetails were saved to the diagnostic log.",
                Icon = TaskDialogIcon.Error,
                Buttons = { openLogs, close },
                DefaultButton = close
            };
            var clicked = owner is not null ? TaskDialog.ShowDialog(owner, page) : TaskDialog.ShowDialog(page);
            if (clicked == openLogs) OpenLogsFolder(log);
        }
        catch
        {
            MessageBox.Show($"Sailwind Chartroom could not start while {stage}.\n\n{SessionLog.Redact(error.Message)}",
                "Sailwind Chartroom", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static void ShowUnexpectedError(SessionLog log, Exception error)
    {
        try
        {
            var openLogs = new TaskDialogButton("Open logs folder");
            var ok = new TaskDialogButton("Continue");
            var page = new TaskDialogPage
            {
                Caption = "Sailwind Chartroom",
                Heading = "Something went wrong",
                Text = $"An unexpected error occurred.\n\n{SessionLog.Redact(error.Message)}\n\nDetails were saved to the diagnostic log.",
                Icon = TaskDialogIcon.Warning,
                Buttons = { openLogs, ok },
                DefaultButton = ok
            };
            if (TaskDialog.ShowDialog(page) == openLogs) OpenLogsFolder(log);
        }
        catch
        {
        }
    }
}
