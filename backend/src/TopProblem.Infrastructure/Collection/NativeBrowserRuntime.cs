using System.Diagnostics;
using System.Text.Json;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record NativeBrowserStatus(bool Ready, string Code);
public static class NativeBrowserRuntime
{
    public static async Task<NativeBrowserStatus> InspectAsync(LiveResearchOptions options, CancellationToken ct)
    {
        if (!options.Enabled) return new(false, "Disabled");
        if (!File.Exists(options.BrowserScript)) return new(false, "ScriptMissing");
        var probe = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(options.BrowserScript))!, "runtime.cjs");
        if (!File.Exists(probe)) return new(false, "RuntimeProbeMissing");
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct); deadline.CancelAfter(TimeSpan.FromSeconds(10));
        var start = new ProcessStartInfo(options.NodeExecutable) { UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true };
        start.ArgumentList.Add(probe);
        using var process = new Process { StartInfo = start };
        try { process.Start(); } catch (System.ComponentModel.Win32Exception) { return new(false, "NodeMissing"); }
        try
        {
            var output = process.StandardOutput.ReadToEndAsync(deadline.Token); var error = process.StandardError.ReadToEndAsync(deadline.Token);
            await process.WaitForExitAsync(deadline.Token); await error; var json = await output;
            if (process.ExitCode != 0 || json.Length > 2048) return new(false, "BrowserLaunchFailed");
            var result = JsonSerializer.Deserialize<NativeBrowserStatus>(json, Intelligence.Json);
            return result is { Ready: true, Code: "BrowserReady" } ? result : new(false, result?.Code is "BrowserMissing" ? "BrowserMissing" : "BrowserLaunchFailed");
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new(false, "RuntimeProbeTimeout"); }
        catch (JsonException) { return new(false, "BrowserLaunchFailed"); }
        finally { if (!process.HasExited) process.Kill(true); }
    }
}
