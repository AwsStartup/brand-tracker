using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class NativeBrowserRuntimeTests
{
    [Fact]
    public async Task DisabledAndMissingScriptNeverPretendBrowserIsReady()
    {
        Assert.Equal(new(false,"Disabled"),await NativeBrowserRuntime.InspectAsync(new(){Enabled=false},default));
        Assert.Equal(new(false,"ScriptMissing"),await NativeBrowserRuntime.InspectAsync(new(){BrowserScript="/nonexistent/brandtracker/search.cjs"},default));
    }
    [Fact]
    public async Task ExistingScriptWithoutRuntimeProbeIsNotReadiness()
    {
        var directory=Path.Combine(Path.GetTempPath(),"brandtracker-native-probe-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(directory);
        try{
            var script=Path.Combine(directory,"search.cjs");await File.WriteAllTextAsync(script,"// fixture only");
            Assert.Equal(new(false,"RuntimeProbeMissing"),await NativeBrowserRuntime.InspectAsync(new(){BrowserScript=script},default));
            await File.WriteAllTextAsync(Path.Combine(directory,"runtime.cjs"),"// fixture only");
            Assert.Equal(new(false,"NodeMissing"),await NativeBrowserRuntime.InspectAsync(new(){BrowserScript=script,NodeExecutable=Path.Combine(directory,"missing-node")},default));
        }finally{Directory.Delete(directory,true);}
    }
}
