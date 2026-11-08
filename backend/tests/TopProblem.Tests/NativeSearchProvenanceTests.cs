using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;
using Xunit;

namespace TopProblem.Tests;

public class NativeSearchProvenanceTests
{
    [Theory]
    [InlineData(4, 2, "visible-organic-links", "dom", "saved-session", "vi-VN", true)]
    [InlineData(4, 2, "visible-organic-links", "native-response", "other-account", "untrusted", false)]
    [InlineData(-1, 200, "global-top", "unsafe", "other-account", "untrusted", false)]
    public async Task WorkerProvenanceIsBoundedAndSurvivesBackendProjection(int position, int batch,
        string scope, string method, string contextMode, string locale, bool valid)
    {
        var directory = Path.Combine(Path.GetTempPath(), "brandtracker-provenance-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        try
        {
            const string url = "https://www.youtube.com/watch?v=abcdefghijk";
            var payload = JsonSerializer.Serialize(new { urls = new[] { url }, contextMode, locale,
                hits = new[] { new { url, rank = 99, nativePosition = position, observationBatch = batch,
                    positionScope = scope, observationMethod = method, title = "Mẫu kiểm thử" } } });
            var script = Path.Combine(directory, "fixture.cjs");
            await File.WriteAllTextAsync(script, "process.stdin.once('data',()=>process.stdout.write(" + JsonSerializer.Serialize(payload) + "));");
            var search = new SocialSearch(new() { BrowserScript = script, SessionDirectory = directory },
                RedditClientTests.PublicClient(new ScriptedHandler(), new()), new());
            var result = await search.SearchAsync("youtube", "AWS", 5, default);
            var hit = Assert.Single(result.Hits!);
            Assert.Equal(1, hit.Rank);
            Assert.Equal(valid ? position : null, hit.NativePosition);
            Assert.Equal(valid ? batch : null, hit.ObservationBatch);
            Assert.Equal(valid ? scope : null, hit.PositionScope);
            Assert.Equal(valid ? method : null, hit.ObservationMethod);
            Assert.Equal(valid ? contextMode : null, result.ContextMode);
            Assert.Equal(valid ? locale : null, result.Locale);
        }
        finally { Directory.Delete(directory, true); }
    }

    [Fact]
    public void OlderStoredProgressHasUnknownObservationMetadata()
    {
        var result = JsonSerializer.Deserialize<SocialSearchResult>("""{"urls":[],"hits":[{"url":"https://www.youtube.com/watch?v=abcdefghijk","rank":1}]}""", Intelligence.Json)!;
        Assert.Null(result.ContextMode);
        Assert.Null(result.Locale);
        Assert.Null(Assert.Single(result.Hits!).NativePosition);
    }
}
