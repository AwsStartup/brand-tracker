using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class IntelligenceConfigurationTests
{
    private const string Secret = "synthetic-provider-key-for-tests";
    private static Dictionary<string, JsonElement> Values(int tokens = 1500) => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new {
        enabled = true, extractionProvider = "OpenAI", extractionModel = "test-extraction", extractionApiKeyMode = "replace", extractionApiKey = Secret,
        embeddingProvider = "OpenAI", embeddingModel = "test-vector", embeddingApiKeyMode = "replace", embeddingApiKey = Secret,
        jevEnabled = false, jevModel = "jev-1.13.0", jevMinConfidence = 0.8, jevApiKeyMode = "clear", jevApiKey = "",
        maxContextChars = 12000, maxOutputTokens = tokens, timeoutSeconds = 60
    }))!;
    private static void Set(Dictionary<string, JsonElement> values, string key, object value) => values[key] = JsonSerializer.SerializeToElement(value);
    private static Task<BusinessUser> Account(ProblemDbContext db, string role = "Admin") =>
        new AccountService(db, new(db, new())).Register(new(Guid.NewGuid() + "@example.test", "AI config", "configuration-password-123"), default, role);
    private static IntelligenceConfiguration Reader(ProblemDbContext db, IDataProtectionProvider protector) => new(db, new(new()), protector);

    [Theory]
    [InlineData("maxOutputTokens", 8001)]
    [InlineData("timeoutSeconds", 0)]
    [InlineData("maxContextChars", 24001)]
    [InlineData("jevMinConfidence", 2)]
    public void RejectsOutOfRangeWithoutEchoingKeys(string key, int value)
    {
        var values = Values(); Set(values, key, value);
        Assert.DoesNotContain(Secret, Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(values, new())).Message);
    }

    [Fact]
    public void RejectsUnknownMissingTypesProvidersPathsAndCredentialReuseAcrossProvider()
    {
        var values = Values(); values.Remove("enabled");
        Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(values, new()));
        values = Values(); Set(values, "extra", true);
        Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(values, new()));
        foreach (var item in new[] { ("enabled", "true"), ("extractionModel", "https://bad.invalid"), ("extractionProvider", "Custom"), ("extractionApiKey", "key\r\nheader"), ("jevApiKeyMode", "wrong") })
        {
            values = Values(); Set(values, item.Item1, item.Item2);
            Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(values, new()));
        }
        values = Values(); Set(values, "extractionProvider", "Gemini"); Set(values, "extractionApiKeyMode", "keep"); Set(values, "extractionApiKey", "");
        Assert.Throws<ArgumentException>(() => IntelligenceConfigurationService.Normalize(values, new() { Extraction = new() { ApiKey = Secret } }));
    }

    [SqlFact]
    public async Task DraftPublishRollbackAreEncryptedRedactedAndSnapshotIsStable()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db);
        var protector = new EphemeralDataProtectionProvider(); var reader = Reader(f.Db, protector);
        var service = new IntelligenceConfigurationService(f.Db, reader);
        var old = reader.Snapshot(); Assert.False(old.Enabled);
        var draft = await service.Save(admin.Id, new(0, Values()), false, default);
        Assert.False(Reader(f.Db, protector).Snapshot().Enabled);
        var first = await service.Save(admin.Id, new(0, Values()), true, default);
        var active = Reader(f.Db, protector).Snapshot();
        Assert.True(active.Ready); Assert.Equal(Secret, active.Extraction.ApiKey);
        Assert.Equal("config-" + first.Revision, active.Embedding.Revision);
        Assert.Same(old, reader.Snapshot()); Assert.False(old.Enabled);
        var next = Values(2300); Set(next, "extractionApiKeyMode", "keep"); Set(next, "extractionApiKey", "");
        var second = await service.Save(admin.Id, new(first.Revision, next), true, default);
        Assert.Equal(1500, active.MaxOutputTokens);
        Assert.Equal(2300, Reader(f.Db, protector).Snapshot().MaxOutputTokens);
        var restored = await service.Rollback(admin.Id, new(second.Revision, first.Revision), default);
        Assert.Equal(first.Revision, restored.RestoredFrom);
        Assert.Equal(1500, Reader(f.Db, protector).Snapshot().MaxOutputTokens);
        var group = await service.Group(admin.Id, default);
        Assert.Equal(4, group.History.Length);
        Assert.Equal(true, group.Fields.Single(x => x.Key == "extractionApiKey").Value);
        var exposed = JsonSerializer.Serialize(new { group, draft, first, second, restored, audit = await f.Db.BusinessAudit.ToArrayAsync() });
        Assert.DoesNotContain(Secret, exposed);
        Assert.All(await f.Db.Set<SystemConfigRevision>().ToArrayAsync(), r => { Assert.DoesNotContain(Secret, r.ValuesJson); Assert.True(r.ValuesJson.Length <= 4000); });
        Assert.Equal(503, Assert.Throws<BusinessException>(() => Reader(f.Db, new EphemeralDataProtectionProvider()).Snapshot()).Status);
        Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }

    [SqlFact]
    public async Task ConcurrentPublishHasOneWinnerAndAccessRevocationBlocksWrites()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db); var member = await Account(f.Db, "Member");
        var protector = new EphemeralDataProtectionProvider(); var options = new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options;
        async Task<int> Publish(int tokens)
        {
            await using var db = new ProblemDbContext(options);
            try { await new IntelligenceConfigurationService(db, Reader(db, protector)).Save(admin.Id, new(0, Values(tokens)), true, default); return 200; }
            catch (BusinessException e) { return e.Status; }
        }
        Assert.Equal(new[] { 200, 409 }, (await Task.WhenAll(Publish(1000), Publish(2000))).Order().ToArray());
        var service = new IntelligenceConfigurationService(f.Db, Reader(f.Db, protector));
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => service.Group(member.Id, default))).Status);
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => service.Save(member.Id, new(1, Values()), true, default))).Status);
        Assert.Equal(409, (await Assert.ThrowsAsync<BusinessException>(() => service.Validate(admin.Id, new(0, Values()), default))).Status);
        await f.Db.BusinessUsers.Where(u => u.Id == admin.Id).ExecuteUpdateAsync(p => p.SetProperty(u => u.Disabled, true));
        Assert.Equal(403, (await Assert.ThrowsAsync<BusinessException>(() => service.Save(admin.Id, new(1, Values()), true, default))).Status);
        Assert.Single(await f.Db.Set<SystemConfigRevision>().ToArrayAsync());
    }

    [SqlFact]
    public async Task RuntimeScopesUsePublishedModelAndKeyWithSharedOptionsAndOfficialEndpoint()
    {
        await using var f = await SqlTestDb.CreateAsync(); var admin = await Account(f.Db);
        var protector = new EphemeralDataProtectionProvider(); var services = new ServiceCollection();
        services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(f.Db.Database.GetConnectionString()));
        services.AddSingleton<IDataProtectionProvider>(protector); services.AddRuntimeIntelligence(new());
        using var provider = services.BuildServiceProvider(new ServiceProviderOptions { ValidateScopes = true, ValidateOnBuild = true });
        using var before = provider.CreateScope(); var original = before.ServiceProvider.GetRequiredService<IntelligenceOptions>();
        var command = new IntelligenceConfigurationService(f.Db, Reader(f.Db, protector));
        var published = await command.Save(admin.Id, new(0, Values()), true, default);
        using var after = provider.CreateScope(); var options = after.ServiceProvider.GetRequiredService<IntelligenceOptions>();
        Assert.False(original.Ready); Assert.True(options.Ready);
        Assert.Same(options, after.ServiceProvider.GetRequiredService<IntelligenceConfiguration>().Snapshot());
        Assert.Same(after.ServiceProvider.GetRequiredService<IProblemExtractor>(), after.ServiceProvider.GetRequiredService<IResearchSynthesizer>());
        var handler = new FakeEmbeddingHandler(); var ai = new AiProvider(new HttpClient(handler), options);
        Assert.Equal(2, (await ai.EmbedAsync("test", true, default)).Length);
        Assert.Equal("https://api.openai.com/v1/embeddings", handler.Url);
        Assert.Equal(Secret, handler.Key); Assert.Equal("test-vector", handler.Model);
        var disabled = Values(); Set(disabled, "enabled", false); Set(disabled, "extractionApiKeyMode", "clear"); Set(disabled, "extractionApiKey", "");
        await command.Save(admin.Id, new(published.Revision, disabled), true, default);
        using var cleared = provider.CreateScope(); Assert.False(cleared.ServiceProvider.GetRequiredService<IntelligenceOptions>().Ready);
        Assert.True(options.Ready);
    }

    private sealed class FakeEmbeddingHandler : HttpMessageHandler
    {
        public string? Url, Key, Model;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Url = request.RequestUri!.AbsoluteUri; Key = request.Headers.Authorization!.Parameter;
            using var body = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(ct)); Model = body.RootElement.GetProperty("model").GetString();
            return new(HttpStatusCode.OK) { Content = new StringContent("{\"data\":[{\"embedding\":[1,0]}]}", Encoding.UTF8, "application/json") };
        }
    }
}
