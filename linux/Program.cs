using System.Runtime.Versioning;
using Gio;

[assembly: SupportedOSPlatform("linux")]

namespace SailwindChartroom.Linux;

internal static class Program
{
    public const string AppId = "com.skeptic043.SailwindChartroom";

    public static int Main(string[] args)
    {
        var options = LaunchOptions.Parse(args);
        WebKit.Module.Initialize();

        var flags = options.IsSmoke ? ApplicationFlags.NonUnique : ApplicationFlags.FlagsNone;
        var app = Gtk.Application.New(AppId, flags);
        ChartWindow? window = null;

        app.OnActivate += (_, _) =>
        {
            if (window is not null)
            {
                window.Present();
                return;
            }
            window = new ChartWindow(app, options);
            window.Present();
        };

        return app.RunWithSynchronizationContext(null);
    }
}
