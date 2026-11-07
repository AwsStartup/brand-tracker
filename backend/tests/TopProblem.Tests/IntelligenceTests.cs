using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class IntelligenceTests
{
    internal static IntelligenceOptions Options(bool vectors = true) => new()
    {
        Enabled = true, Extraction = new() { Model = "test-model", ApiKey = "test-key-never-real" },
        Embedding = new() { Model = vectors ? "test-embedding" : "", ApiKey = vectors ? "test-key-never-real" : "" }
    };
    internal static Content[] Rows()
    {
        var now = DateTime.UtcNow;
        return [new() { Id = "fixture:p", ExternalId = "p", Source = "fixture", Kind = "Post", PostId = "fixture:p",
            Title = "Discussion of coding tools and developer workflows", Body = "Tell us about your experience.", ExpiresUtc = now.AddHours(1), CreatedUtc = new(2025, 1, 1) },
            new() { Id = "fixture:c", ExternalId = "c", Source = "fixture", PostId = "fixture:p", ParentId = "fixture:p", Author = "tester",
                Body = "I waste two hours manually copying code every morning.", ExpiresUtc = now.AddHours(1), CreatedUtc = new(2025, 2, 1) }];
    }
    internal static MentionDraft Draft(ConversationContext c) => new("Sao chép code thủ công tốn thời gian", "Workflow", "IT", "Developer", "Copy code",
        "ReportsProblem", "Negative", true, [new(c.AnchorId, "body", c.Parts.Single(p => p.Id == c.AnchorId).Body!)], []);
    internal static ConversationContext Context()
    { var rows = Rows(); return Intelligence.Context(rows[1], rows[0], rows.ToDictionary(c => c.Id), DateTime.UtcNow); }

    [Fact]
    public void EvidenceRejectsUnknownIdsAndFabricatedQuotes()
    {
        var c = Context(); var valid = Draft(c);
        Assert.Single(JsonSerializer.Deserialize<EvidenceSpan[]>(Intelligence.Validate(valid, c).EvidenceJson, Intelligence.Json)!);
        Assert.Throws<AnalysisException>(() => Intelligence.Validate(valid with { Evidence = [new("other", "body", "fake")] }, c));
        Assert.Throws<AnalysisException>(() => Intelligence.Validate(valid with { Evidence = [new(c.AnchorId, "body", "not present")] }, c));
        Assert.Throws<AnalysisException>(() => Intelligence.Validate(valid with { Claims = [new("Need", "invented", [])] }, c));
    }
    [Fact]
    public void ShortReplyRequiresBothAnchorAndParentEvidence()
    {
        var rows = Rows(); var reply = new Content { Id = "fixture:reply", Body = "Same here", ParentId = rows[1].Id, ExpiresUtc = DateTime.UtcNow.AddHours(1) };
        var context = Intelligence.Context(reply, rows[0], rows.Append(reply).ToDictionary(c => c.Id), DateTime.UtcNow);
        Assert.Throws<AnalysisException>(() => Intelligence.Validate(Draft(context), context));
        var valid = Draft(context) with { Stance = "Agrees", SelfReported = null,
            Evidence = [new(reply.Id, "body", reply.Body), new(rows[1].Id, "body", rows[1].Body!)] };
        Assert.Equal("Agrees", Intelligence.Validate(valid, context).Stance);
        Assert.Throws<AnalysisException>(() => Intelligence.Validate(valid with
        { Evidence = [new(reply.Id, "body", reply.Body), new(rows[0].Id, "body", rows[0].Body!)] }, context));
    }
    [Fact]
    public void ContextDetectsCyclesTruncationAndEditedParents()
    {
        var rows = Rows(); var original = Intelligence.Context(rows[1], rows[0], rows.ToDictionary(c => c.Id), DateTime.UtcNow);
        rows[0].Body += " changed";
        Assert.NotEqual(original.Hash, Intelligence.Context(rows[1], rows[0], rows.ToDictionary(c => c.Id), DateTime.UtcNow).Hash);
        rows[1].ParentId = rows[1].Id;
        Assert.True(Intelligence.Context(rows[1], rows[0], rows.ToDictionary(c => c.Id), DateTime.UtcNow).Incomplete);
        Assert.True(Intelligence.Context(rows[1], rows[0], rows.ToDictionary(c => c.Id), DateTime.UtcNow, 10).Incomplete);
    }
    [Fact]
    public void VectorValidationRejectsNonFiniteZeroAndMixedDimensions()
    {
        Assert.Throws<AnalysisException>(() => VectorMath.Normalize([0, 0]));
        Assert.Throws<AnalysisException>(() => VectorMath.Normalize([float.NaN, 1]));
        Assert.Throws<AnalysisException>(() => VectorMath.Cosine(VectorMath.Encode([1, 0, 0]), [1, 0]));
        Assert.Equal(1, VectorMath.Cosine(VectorMath.Encode(VectorMath.Normalize([3, 4])), VectorMath.Normalize([3, 4])), 5);
    }
    [Theory]
    [InlineData("OpenAI")]
    [InlineData("Gemini")]
    public async Task ProviderSendsSchemaAndParsesActualResponseShape(string provider)
    {
        var options = Options(); options.Extraction.Provider = provider; var context = Context();
        var output = JsonSerializer.Serialize(new ExtractionDocument([Draft(context)]), Intelligence.Json);
        var response = provider == "OpenAI" ? JsonSerializer.Serialize(new { status = "completed", output = new[] { new { type = "message", content = new[] { new { type = "output_text", text = output } } } }, usage = new { input_tokens = 100, output_tokens = 30 } })
            : JsonSerializer.Serialize(new { candidates = new[] { new { finishReason = "STOP", content = new { parts = new[] { new { text = output } } } } }, usageMetadata = new { promptTokenCount = 100, candidatesTokenCount = 30 } });
        var handler = new AiTestHandler(response);
        var result = await new AiProvider(new(handler), options).ExtractLegacyAsync(context, default);
        Assert.Single(result.Document.Problems); Assert.Equal(100, result.InputTokens); Assert.Equal(30, result.OutputTokens);
        Assert.DoesNotContain("test-key", handler.Url); Assert.Contains("schema", handler.Body!, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(provider == "OpenAI" ? "api.openai.com" : "generativelanguage.googleapis.com", new Uri(handler.Url!).Host);
        if (provider == "OpenAI")
        {
            var sent = JsonDocument.Parse(handler.Body!).RootElement;
            Assert.False(sent.GetProperty("store").GetBoolean());
            Assert.Contains("\"anchor\":", sent.GetProperty("input").GetString());
            Assert.Contains("\"background\":", sent.GetProperty("input").GetString());
            Assert.Equal(1, sent.GetProperty("text").GetProperty("format").GetProperty("schema")
                .GetProperty("properties").GetProperty("problems").GetProperty("maxItems").GetInt32());
        }
    }
    [Fact]
    public async Task ProviderReportsRefusalAndHttpErrorsWithoutResponseSecrets()
    {
        var refusal = new AiProvider(new(new AiTestHandler("""{"status":"completed","output":[{"type":"message","content":[{"type":"refusal","refusal":"no"}]}]}""")), Options());
        Assert.Equal("AiRefused", (await Assert.ThrowsAsync<AnalysisException>(() => refusal.ExtractAsync(Context(), default))).Message);
        var error = new AiProvider(new(new AiTestHandler("secret-content", HttpStatusCode.Unauthorized)), Options());
        Assert.Equal("AiHttp401", (await Assert.ThrowsAsync<AnalysisException>(() => error.ExtractAsync(Context(), default))).Message);
    }
    [Theory]
    [InlineData("OpenAI", "{\"data\":[{\"embedding\":[3,4]}]}")]
    [InlineData("Gemini", "{\"embedding\":{\"values\":[3,4]}}")]
    public async Task EmbeddingAdaptersNormalizeBothProviderFormats(string provider, string response)
    {
        var options = Options(); options.Embedding.Provider = provider; var handler = new AiTestHandler(response);
        var v = await new AiProvider(new(handler), options).EmbedAsync("query", true, default);
        Assert.Equal(0.6f, v[0], 5); Assert.Equal(0.8f, v[1], 5);
        if (provider == "Gemini") Assert.Contains("RETRIEVAL_QUERY", handler.Body);
    }
    [SqlFact]
    public async Task AnalysisPersistsEvidenceAndVectorsAndReplaysSubmission()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await Seed(db);
        var model = new TestIntelligenceModel(); var service = new ThreadIntelligence(db, Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(20), "test-analysis", default);
        Assert.Equal(run.Id, (await service.SubmitAsync("fixture:p", new(20), "test-analysis", default)).Id);
        await service.RunAsync(run.Id, default); var view = await service.ViewAsync("fixture:p", default);
        Assert.Equal("Complete", view.Status); Assert.Single(view.Problems); Assert.Single(await db.MentionEmbeddings.ToListAsync());
        Assert.Equal("source-excerpt", view.Problems[0].TextMode);
        Assert.Equal(Rows()[1].Body, view.Problems[0].Evidence[0].Quote);
        var discovery = new ProblemDiscovery(db, service, Options(), model, new SqlExactVectorStore(db));
        var result = await discovery.SearchAsync(new("ý tưởng startup IT năm 2025"), default);
        Assert.Equal("hybrid-sql-exact-rrf", result.Mode); Assert.Single(result.Items);
        Assert.Empty((await discovery.SearchAsync(new("startup IT năm 2024"), default)).Items);
        var next = await service.SubmitAsync("fixture:p", new(20), "test-analysis-next", default);
        await service.RunAsync(next.Id, default);
        Assert.Equal(1, (await discovery.SearchAsync(new("startup IT năm 2025"), default)).IndexedMentions);
    }
    [SqlFact]
    public async Task EmbeddingFailureKeepsEvidenceAndStopsRemainingBudget()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await Seed(db);
        var model = new TestIntelligenceModel { EmbeddingFailure = true };
        var service = new ThreadIntelligence(db, Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "embedding-error", default);
        await service.RunAsync(run.Id, default);
        var view = await service.ViewAsync("fixture:p", default);
        Assert.Equal("Partial", view.Status); Assert.Equal("AiHttp429", view.Run!.ErrorCode);
        Assert.Single(view.Problems); Assert.Equal(1, model.Calls); Assert.Empty(await db.MentionEmbeddings.ToListAsync());
    }
    [SqlFact]
    public async Task ParentEditPurgesDerivedDataWithinMutationTransaction()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await Seed(db);
        var model = new TestIntelligenceModel(); var service = new ThreadIntelligence(db, Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "edit", default); await service.RunAsync(run.Id, default);
        var parent = Rows()[0]; parent.Body = "Edited parent changes context"; parent.ContentHash = "changed";
        await using (var tx = await db.Database.BeginTransactionAsync())
        { await new ContentStore(db).UpsertAsync(parent, default); await db.SaveChangesAsync(); await tx.CommitAsync(); }
        Assert.Empty(await db.ProblemMentions.ToListAsync()); Assert.Empty(await db.MentionEmbeddings.ToListAsync());
        Assert.Equal("Obsolete", (await service.ViewAsync("fixture:p", default)).Status);
    }
    [SqlFact]
    public async Task SuppressionDuringProviderCallCannotResurrectEvidence()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await Seed(db);
        var model = new TestIntelligenceModel { BeforeExtract = () => new ContentStore(db).SuppressAsync("fixture:c", default) };
        var service = new ThreadIntelligence(db, Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "race", default); await service.RunAsync(run.Id, default);
        Assert.Empty(await db.ProblemMentions.ToListAsync()); Assert.Equal("Obsolete", (await service.ViewAsync("fixture:p", default)).Status);
    }
    [SqlFact]
    public async Task ExpiryHidesEvidenceBeforeMaintenanceAndPurgesVectorsAfterwards()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await Seed(db);
        var model = new TestIntelligenceModel(); var service = new ThreadIntelligence(db, Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "expiry", default); await service.RunAsync(run.Id, default);
        await db.Contents.Where(c => c.Id == "fixture:c").ExecuteUpdateAsync(p => p.SetProperty(c => c.ExpiresUtc, DateTime.UtcNow.AddSeconds(-1)));
        Assert.Empty((await service.ViewAsync("fixture:p", default)).Problems);
        await new ContentStore(db).PurgeExpiredAsync(default);
        Assert.Empty(await db.MentionEmbeddings.ToListAsync());
    }
    [SqlFact]
    public async Task InvalidEvidenceIsReviewRequiredNotNoProblemFound()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await Seed(db);
        var model = new TestIntelligenceModel { InvalidQuote = true }; var service = new ThreadIntelligence(db, Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "invalid", default); await service.RunAsync(run.Id, default);
        var result = await service.ViewAsync("fixture:p", default);
        Assert.Equal("Partial", result.Status); Assert.Equal(1, result.Run!.Rejected); Assert.Empty(result.Problems);
    }
    [SqlFact]
    public async Task RecoveryNeverRebillsInterruptedCallAndCancellationStopsPendingUnits()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; await Seed(db);
        var model = new TestIntelligenceModel(); var service = new ThreadIntelligence(db, Options(), model, model);
        var run = await service.SubmitAsync("fixture:p", new(), "recovery", default);
        await db.AnalysisUnits.Where(u => u.RunId == run.Id).ExecuteUpdateAsync(p => p.SetProperty(u => u.State, "Processing"));
        await service.RunAsync(run.Id, default);
        Assert.Equal(0, model.Calls); Assert.Equal("Partial", (await service.ViewAsync("fixture:p", default)).Status);
        Assert.True((await service.ViewAsync("fixture:p", default)).Run!.UsageIncomplete);
        var next = await service.SubmitAsync("fixture:p", new(), "cancel", default);
        await db.AnalysisRuns.Where(r => r.Id == next.Id).ExecuteUpdateAsync(p => p.SetProperty(r => r.CancelRequested, true));
        await service.RunAsync(next.Id, default); Assert.Equal(0, model.Calls);
        Assert.Equal("Cancelled", (await service.ViewAsync("fixture:p", default)).Status);
    }
    internal static async Task Seed(ProblemDbContext db)
    { db.Contents.AddRange(Rows()); await db.SaveChangesAsync(); db.ChangeTracker.Clear(); }
}

internal sealed class TestIntelligenceModel : IProblemExtractor, IEmbeddingProvider
{
    public int Calls { get; private set; }
    public bool InvalidQuote { get; set; }
    public bool EmbeddingFailure { get; set; }
    public Func<Task>? BeforeExtract { get; set; }
    public async Task<ExtractionResponse> ExtractAsync(ConversationContext context, CancellationToken token)
    {
        Calls++; if (BeforeExtract != null) await BeforeExtract();
        if (context.AnchorId != "fixture:c") return new(new([]), 10, 5);
        var draft = IntelligenceTests.Draft(context);
        if (InvalidQuote) draft = draft with { Evidence = [new(context.AnchorId, "body", "fabricated")] };
        return new(new([draft]), 20, 10);
    }
    public Task<float[]> EmbedAsync(string text, bool query, CancellationToken token) => EmbeddingFailure
        ? Task.FromException<float[]>(new AnalysisException("AiHttp429")) : Task.FromResult(new float[] { 1, 0 });
}
internal sealed class AiTestHandler(string response, HttpStatusCode status = HttpStatusCode.OK) : HttpMessageHandler
{
    public string? Body { get; private set; }
    public string? Url { get; private set; }
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Url = request.RequestUri!.ToString(); Body = await request.Content!.ReadAsStringAsync(cancellationToken);
        return new(status) { Content = new StringContent(response, Encoding.UTF8, "application/json") };
    }
}
