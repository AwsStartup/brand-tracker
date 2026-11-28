using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CrawlGatewayPayloadTests
{
    private sealed class Transport(string? link, string? externalId) : ICrawlGatewayTransport
    {
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition p, CrawlGatewayRequest r, CancellationToken ct)
        {
            var key = "youtube:v_jNQXAC9IVRw";
            var post = new Content { Id = key, Source = "youtube", ExternalId = "v_jNQXAC9IVRw", Kind = "Post", PostId = key,
                Permalink = "https://www.youtube.com/watch?v=jNQXAC9IVRw", RawJson = "{\"token\":\"secret-token\"}" };
            var comment = new Content { Id = "youtube:" + externalId, ExternalId = externalId!, Source = "youtube", Kind = "Comment",
                PostId = key, ParentId = key, Body = "Phản hồi của người dùng", Permalink = link };
            return Task.FromResult(new CrawlGatewayResponse(1, r.Source, r.Operation, Page: new([post, comment], null), Complete: true));
        }
    }
    [Theory]
    [InlineData("javascript:alert(1)", "c_one")]
    [InlineData("https://youtube.com.evil.example/watch?v=jNQXAC9IVRw", "c_one")]
    [InlineData("https://user:pass@youtube.com/watch?v=jNQXAC9IVRw", "c_one")]
    [InlineData(null, null)]
    public async Task UntrustedLinksAndNullIdsAreRejectedBeforePersistence(string? link, string? id)
    {
        var p = new CrawlGatewayDefinition { Id = "test", Arguments = ["bridge.py"], FetchSources = ["youtube"] };
        var router = new CrawlGatewayRouter(new() { Enabled = true, Providers = [p] }, new Transport(link, id));
        var error = await Assert.ThrowsAsync<SourceException>(() => router.CallAsync(p, new("fetch", "youtube", "jNQXAC9IVRw"), new(1), default));
        Assert.Equal("GatewayInvalidPayload", error.Code);
    }
    [Fact]
    public async Task ValidCommentsKeepSourceIdentityAndRemoveRawCredentials()
    {
        var p = new CrawlGatewayDefinition { Id = "test", Arguments = ["bridge.py"], FetchSources = ["youtube"] };
        var router = new CrawlGatewayRouter(new() { Enabled = true, Providers = [p] },
            new Transport("https://www.youtube.com/watch?v=jNQXAC9IVRw&lc=one", "c_one"));
        var result = await router.CallAsync(p, new("fetch", "youtube", "jNQXAC9IVRw"), new(1), default);
        Assert.Equal("youtube:c_one", result.Page!.Contents[1].Id);
        Assert.All(result.Page.Contents, c => Assert.DoesNotContain("secret-token", c.RawJson));
    }
}
