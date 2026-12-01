using System.Text.Json;

namespace SailwindChartroom.Linux;

/// <summary>
/// Automated package test runner (mirrors macos/Sources/SailwindChartroom/SmokeTest.swift):
/// runs a script in the loaded page once the host handshake completes, records saves/warnings/errors,
/// writes the report JSON, and exits the application.
/// </summary>
internal sealed class SmokeTest
{
    public List<string> Warnings { get; } = [];
    public List<string> PageErrors { get; } = [];
    public int Saves { get; set; }

    private readonly LaunchOptions options;
    private readonly WebKit.WebView webView;
    private readonly string version;
    private readonly Action flushSave;
    private readonly Action quit;
    private bool started;
    private bool finished;
    private uint timeoutId;

    public SmokeTest(LaunchOptions options, WebKit.WebView webView, string version, Action flushSave, Action quit)
    {
        this.options = options;
        this.webView = webView;
        this.version = version;
        this.flushSave = flushSave;
        this.quit = quit;
        timeoutId = GLib.Functions.TimeoutAddSeconds(0, 90, () =>
        {
            timeoutId = 0;
            Fail("The test did not finish in 90 seconds.");
            return false;
        });
    }

    public void PageIsReady()
    {
        if (started) return;
        if (options.SmokeScript is null || !File.Exists(options.SmokeScript))
        {
            Fail("The test script could not be read.");
            return;
        }
        started = true;
        string script = File.ReadAllText(options.SmokeScript);
        _ = RunAsync(script);
    }

    private async Task RunAsync(string script)
    {
        try
        {
            // Wrap the scenario body in an async IIFE and store the JSON result or error on window.__smokeDone.
            string wrapped = $$"""
                (async () => {
                  try {
                    const value = await (async () => {
                {{script}}
                    })();
                    window.__smokeDone = { ok: true, result: typeof value === "string" ? value : null };
                  } catch (err) {
                    window.__smokeDone = { ok: false, error: String(err && err.stack || err) };
                  }
                })();
                true;
                """;
            await webView.EvaluateJavascriptAsync(wrapped);

            for (int i = 0; i < 600; i++)
            {
                if (finished) return;
                await Task.Delay(100);
                var poll = await webView.EvaluateJavascriptAsync("window.__smokeDone ? JSON.stringify({ done: window.__smokeDone, errors: window.__smokeErrors || [] }) : ''");
                string text = poll?.ToString() ?? "";
                if (text.Length == 0) continue;

                using var doc = JsonDocument.Parse(text);
                if (doc.RootElement.TryGetProperty("errors", out var errs) && errs.ValueKind == JsonValueKind.Array)
                {
                    foreach (var errItem in errs.EnumerateArray())
                    {
                        if (errItem.ValueKind == JsonValueKind.String && errItem.GetString() is { Length: > 0 } msg)
                        {
                            PageErrors.Add(msg);
                        }
                    }
                }
                var done = doc.RootElement.GetProperty("done");
                bool ok = done.TryGetProperty("ok", out var okProp) && okProp.ValueKind == JsonValueKind.True;
                if (ok)
                {
                    string? result = done.TryGetProperty("result", out var r) && r.ValueKind == JsonValueKind.String ? r.GetString() : null;
                    Finish(result, result is null ? "The test script must return text." : null);
                }
                else
                {
                    string err = done.TryGetProperty("error", out var e) && e.ValueKind == JsonValueKind.String ? e.GetString()! : "The test script failed.";
                    Finish(null, err);
                }
                return;
            }
            Fail("The test script timed out.");
        }
        catch (Exception error)
        {
            Fail($"The test script failed: {error.Message}");
        }
    }

    public void Fail(string message) => Finish(null, message);

    private void Finish(string? result, string? error)
    {
        if (finished) return;
        finished = true;
        if (timeoutId != 0)
        {
            GLib.Functions.SourceRemove(timeoutId);
            timeoutId = 0;
        }
        flushSave();

        var report = new
        {
            ok = error is null,
            error,
            handshake = started,
            result,
            saves = Saves,
            warnings = Warnings,
            pageErrors = PageErrors,
            version
        };

        if (options.SmokeReport is not null)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(options.SmokeReport)!);
            File.WriteAllText(options.SmokeReport, JsonSerializer.Serialize(report, new JsonSerializerOptions { WriteIndented = true }));
        }
        quit();
    }
}
