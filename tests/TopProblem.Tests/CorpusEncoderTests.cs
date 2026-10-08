using System.Net;
using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CorpusEncoderTests
{
    private sealed class Handler(bool invalidModel = false) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Assert.True(request.Content!.Headers.ContentLength > 0);
            Assert.Equal("/encode", request.RequestUri!.AbsolutePath);
            Assert.True(request.Headers.Contains("X-Semantic-Token"));
            using var payload = JsonDocument.Parse(await request.Content.ReadAsStringAsync(ct));
            Assert.True(payload.RootElement.GetProperty("query").GetBoolean());
            var vector = new float[384]; vector[0] = 1;
            return new(HttpStatusCode.OK) { Content = new StringContent(JsonSerializer.Serialize(new {
                model = invalidModel ? "foreign-space" : CorpusSemanticIndex.Model, vectors = new[] { vector }
            })) };
        }
    }
    [Fact] public async Task BoundedEncodingRequestUsesPinnedModelSpace()
    {
        var result = await new CorpusEncoder(new(new Handler()), new() { Token = new string('x',32) }).EncodeAsync(["tiếng Việt"],true,default);
        Assert.Equal(384, Assert.Single(result.Vectors).Length);
        await Assert.ThrowsAsync<AnalysisException>(() => new CorpusEncoder(new(new Handler(true)),new()).EncodeAsync(["q"],true,default));
    }
}
