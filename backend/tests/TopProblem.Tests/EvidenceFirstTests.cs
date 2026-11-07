using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class EvidenceFirstTests
{
    private const string Annotation = """{"act":"Report"}""";
    private const string Grounded = """{"category":"Workflow","sentiment":"Negative","selfReported":true,"claims":[{"kind":"Impact","segmentId":"s0"}]}""";

    [Theory]
    [InlineData("OpenAI")]
    [InlineData("Gemini")]
    public async Task StagesResolveOriginalEvidenceAndRecordEachCall(string provider)
    {
        var options = IntelligenceTests.Options(); options.Extraction.Provider = provider;
        var handler = new SequenceAiHandler(provider, Annotation, Grounded); var calls = 0; long tokens = 0;
        var result = await new AiProvider(new(handler), options).ExtractAsync(IntelligenceTests.Context(), default,
            new(_ => { calls++; return Task.CompletedTask; }, (input, output, _) => { tokens += input ?? 0; return Task.CompletedTask; }));
        Assert.Equal(2, calls); Assert.Equal(20, tokens); Assert.Equal(20, result.InputTokens);
        var draft = Assert.Single(result.Document.Problems);
        Assert.Equal(IntelligenceTests.Rows()[1].Body, draft.Pain);
        Assert.Equal(draft.Pain, Assert.Single(draft.Claims).Text);
        Assert.Equal(draft.Pain, draft.Evidence.Single(e => e.ContentId == "fixture:c").Quote);
        Assert.Single(JsonSerializer.Deserialize<VerifiedClaim[]>(Intelligence.Validate(draft, IntelligenceTests.Context()).ClaimsJson, Intelligence.Json)!);
        // Rendering cannot change stance, and its schema excludes unselected background segment IDs.
        using var second = JsonDocument.Parse(handler.Bodies[1]);
        var schema = provider == "OpenAI" ? second.RootElement.GetProperty("text").GetProperty("format").GetProperty("schema")
            : second.RootElement.GetProperty("generationConfig").GetProperty("responseJsonSchema");
        Assert.False(schema.GetProperty("properties").TryGetProperty("stance", out _));
        var ids = schema.GetProperty("properties").GetProperty("claims").GetProperty("items").GetProperty("properties")
            .GetProperty("segmentId").GetProperty("enum");
        Assert.Equal("s0", Assert.Single(ids.EnumerateArray()).GetString());
    }

    [Theory]
    [InlineData("Other", null)]
    [InlineData("MetaInstruction", null)]
    [InlineData("GeneralDiscussion", null)]
    [InlineData("Unclear", "InsufficientContext")]
    public async Task TriageShortCircuitsWithoutTreatingAbstentionAsNoProblem(string decision, string? reason)
    {
        var json = JsonSerializer.Serialize(new { act = decision });
        var handler = new SequenceAiHandler("OpenAI", json);
        var result = await new AiProvider(new(handler), IntelligenceTests.Options()).ExtractAsync(IntelligenceTests.Context(), default);
        Assert.Empty(result.Document.Problems); Assert.Equal(reason, result.ReviewReason); Assert.Single(handler.Bodies);
    }

    [Fact]
    public async Task InvalidReferenceCannotBecomeFabricatedQuote()
    {
        var handler = new SequenceAiHandler("OpenAI", Annotation, Grounded.Replace("s0", "invented"));
        var result = await new AiProvider(new(handler), IntelligenceTests.Options()).ExtractAsync(IntelligenceTests.Context(), default);
        Assert.Equal("InvalidEvidenceReference", result.ReviewReason); Assert.Empty(result.Document.Problems); Assert.Equal(2, handler.Bodies.Count);
    }

    [Fact]
    public async Task ClaimCannotBorrowBackgroundSpeakerAndAllUsageIsRetained()
    {
        var handler = new SequenceAiHandler("OpenAI", Annotation, Grounded.Replace("s0", "s1"));
        var result = await new AiProvider(new(handler), IntelligenceTests.Options()).ExtractAsync(IntelligenceTests.Context(), default);
        Assert.Equal("InvalidEvidenceReference", result.ReviewReason); Assert.Equal(20, result.InputTokens); Assert.Empty(result.Document.Problems);
    }

    [Fact]
    public async Task CancellationBetweenStagesPreventsSecondHttpRequest()
    {
        var handler = new SequenceAiHandler("OpenAI", Annotation, Grounded); var attempts = 0;
        var observer = new ExtractionObserver(_ => ++attempts == 2 ? Task.FromException(new AnalysisException("AnalysisStopped")) : Task.CompletedTask,
            (_, _, _) => Task.CompletedTask);
        var error = await Assert.ThrowsAsync<AnalysisException>(() => new AiProvider(new(handler), IntelligenceTests.Options())
            .ExtractAsync(IntelligenceTests.Context(), default, observer));
        Assert.Equal("AnalysisStopped", error.Message); Assert.Single(handler.Bodies);
    }

    [Fact]
    public void SegmentSelectionAlwaysResolvesVerbatimAcrossUnicodeAndChunkBoundaries()
    {
        var context = IntelligenceTests.Context();
        var text = "Không có lỗi!\r\nGiá 12.5 USD. " + new string('ả', 649) + "🙂" + new string('ả', 900);
        context = context with { Parts = [context.Parts[0] with { Body = text }] };
        var segments = AiProvider.Segments(context);
        Assert.All(segments, s => { Assert.Contains(s.Text, text, StringComparison.Ordinal); Assert.InRange(s.Text.Length, 1, 650); });
        Assert.Equal(segments.Length, segments.Select(s => s.Id).Distinct().Count());
        Assert.All(segments, s => { Assert.False(char.IsHighSurrogate(s.Text[^1])); Assert.False(char.IsLowSurrogate(s.Text[0])); });
    }

    [SqlFact]
    public async Task RuntimePersistsAbstentionAndCountsBothRequestsWithoutEmbeddings()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); await IntelligenceTests.Seed(fixture.Db);
        var handler = new SequenceAiHandler("OpenAI", Annotation, Grounded.Replace("s0", "unknown"));
        var options = IntelligenceTests.Options(false); var provider = new AiProvider(new(handler), options);
        var service = new ThreadIntelligence(fixture.Db, options, provider, provider);
        var run = await service.SubmitAsync("fixture:p", new(1), "two-stage", default); await service.RunAsync(run.Id, default);
        var view = await service.ViewAsync("fixture:p", default);
        Assert.Equal("Partial", view.Status); Assert.Equal(2, view.Run!.ProviderCalls); Assert.Equal(20, view.Run.InputTokens);
        Assert.Equal(1, view.Run.Rejected); Assert.Empty(view.Problems); Assert.Equal(0, view.Run.EmbeddingCalls);
        Assert.Equal("ReviewRequired", (await fixture.Db.AnalysisUnits.SingleAsync()).State);
    }

    [Fact]
    public async Task LongAnchorUsesSelectedTailExcerptAndKeepsAllSourceEvidence()
    {
        var context = IntelligenceTests.Context();
        var text = new string('x', 2200) + ". The release now takes 45 minutes.";
        context = context with { Parts = [context.Parts[0] with { Body = text }, context.Parts[1]] };
        var tail = AiProvider.Segments(context).Last(s => s.ContentId == context.AnchorId);
        var output = Grounded.Replace("s0", tail.Id).Replace("\"claims\":", "\"focusSegmentId\":\"" + tail.Id + "\",\"claims\":");
        var handler = new SequenceAiHandler("OpenAI", Annotation, output);
        var result = await new AiProvider(new(handler), IntelligenceTests.Options()).ExtractAsync(context, default);
        var draft = Assert.Single(result.Document.Problems);
        Assert.Equal(tail.Text, draft.Pain);
        Assert.Equal(text, string.Concat(draft.Evidence.Where(e => e.ContentId == context.AnchorId).Select(e => e.Quote)));
        Intelligence.Validate(draft, context);
        Assert.Equal(2, handler.Bodies.Count);
    }

    [Fact]
    public async Task ClippedAnchorIsReviewRequiredWithoutModelCharge()
    {
        var rows = IntelligenceTests.Rows(); rows[1].Body = new string('x', 1999) + "🙂 trailing content";
        var context = Intelligence.Context(rows[1], rows[0], rows.ToDictionary(c => c.Id), DateTime.UtcNow, 2000);
        Assert.True(context.AnchorTruncated);
        Assert.Equal(1999, context.Parts[0].Body!.Length);
        Assert.False(char.IsHighSurrogate(context.Parts[0].Body![^1]));
        var handler = new SequenceAiHandler("OpenAI");
        var result = await new AiProvider(new(handler), IntelligenceTests.Options()).ExtractAsync(context, default);
        Assert.Equal("AnchorContextTruncated", result.ReviewReason); Assert.Empty(handler.Bodies);
    }

    [Fact]
    public async Task DisallowedClaimIsReviewRequiredEvenWhenProviderViolatesSchema()
    {
        var handler = new SequenceAiHandler("OpenAI", """{"act":"Denial"}""", Grounded);
        var result = await new AiProvider(new(handler), IntelligenceTests.Options()).ExtractAsync(IntelligenceTests.Context(), default);
        Assert.Equal("ClaimActMismatch", result.ReviewReason); Assert.Empty(result.Document.Problems);
    }

    [Fact]
    public async Task ExplicitRequestProducesNeedWithOriginalText()
    {
        var context = IntelligenceTests.Context();
        context = context with { Parts = [context.Parts[0] with { Body = "I need automatic export of customer feedback." }, context.Parts[1]] };
        var handler = new SequenceAiHandler("OpenAI", """{"act":"Request"}""", Grounded.Replace("Impact", "Need"));
        var result = await new AiProvider(new(handler), IntelligenceTests.Options()).ExtractAsync(context, default);
        var draft = Assert.Single(result.Document.Problems);
        Assert.Equal("ReportsProblem", draft.Stance); Assert.Equal("Need", Assert.Single(draft.Claims).Kind);
    }

    [SqlFact]
    public async Task SecondStageFailureRetainsFirstStageUsageAndStopsRun()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); await IntelligenceTests.Seed(fixture.Db);
        var handler = new SequenceAiHandler("OpenAI", Annotation, "HTTP429");
        var options = IntelligenceTests.Options(false); var provider = new AiProvider(new(handler), options);
        var service = new ThreadIntelligence(fixture.Db, options, provider, provider);
        var run = await service.SubmitAsync("fixture:p", new(1), "stage-failure", default); await service.RunAsync(run.Id, default);
        var view = await service.ViewAsync("fixture:p", default);
        Assert.Equal("AiHttp429", view.Run!.ErrorCode); Assert.Equal(2, view.Run.ProviderCalls);
        Assert.Equal(10, view.Run.InputTokens); Assert.True(view.Run.UsageIncomplete); Assert.Empty(view.Problems);
    }
}

internal sealed class SequenceAiHandler(string provider, params string[] outputs) : HttpMessageHandler
{
    public List<string> Bodies { get; } = [];
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Bodies.Add(await request.Content!.ReadAsStringAsync(cancellationToken));
        var output = outputs[Bodies.Count - 1];
        if (output == "HTTP429") return new(HttpStatusCode.TooManyRequests) { Content = new StringContent("private-provider-error") };
        var response = provider == "OpenAI" ? JsonSerializer.Serialize(new { status = "completed", output = new[] { new { type = "message", content = new[] { new { type = "output_text", text = output } } } }, usage = new { input_tokens = 10, output_tokens = 5 } })
            : JsonSerializer.Serialize(new { candidates = new[] { new { finishReason = "STOP", content = new { parts = new[] { new { text = output } } } } }, usageMetadata = new { promptTokenCount = 10, candidatesTokenCount = 5 } });
        return new(HttpStatusCode.OK) { Content = new StringContent(response, Encoding.UTF8, "application/json") };
    }
}
