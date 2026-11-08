using System.Net;
using System.Text.Json;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class SourceGovernorTests
{
    [Fact]
    public void UnknownObservationsAndExpiredPausesAreNotReportedAsVerifiedAccess()
    {
        var now = DateTime.UtcNow;
        var state = new SourceGateState { Source = "facebook", PauseUntilUtc = now.AddMinutes(-1), PauseReason = "Challenge" };
        Assert.Equal("Unobserved", SourceGovernorRules.Snapshot(state, now).State);
        state.LeaseUntilUtc = now.AddSeconds(90);
        Assert.Equal("Busy", SourceGovernorRules.Snapshot(state, now).State);
        state.PauseUntilUtc = now.AddHours(1);
        var paused = SourceGovernorRules.Snapshot(state, now);
        Assert.Equal("CoolingDown", paused.State); Assert.Equal("Challenge", paused.Reason);
        Assert.Equal(0, paused.ObservedOperations);
    }

    [Theory]
    [InlineData("RateLimited", 60)]
    [InlineData("AccessDenied", 300)]
    [InlineData("Challenge", 900)]
    [InlineData("LoginRequired", 300)]
    [InlineData("SessionInvalid", 300)]
    public void CooldownPreservesLongerServerDeadline(string outcome, int seconds)
    {
        var now = DateTime.UtcNow; var p = new SourceGovernorPolicy();
        Assert.Equal(now.AddSeconds(seconds), SourceGovernorRules.PauseUntil(outcome, now, now.AddSeconds(-1), p));
        Assert.Equal(now.AddDays(2), SourceGovernorRules.PauseUntil(outcome, now, now.AddDays(2), p));
        Assert.Null(SourceGovernorRules.PauseUntil("Success", now, now.AddDays(2), p));
    }

    [Fact]
    public async Task HttpDate429ConsumesOneRequestThenSharedGateStopsTheRetry()
    {
        var retryAt = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds() + 8);
        var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        response.Headers.RetryAfter = new(retryAt);
        var handler = new ScriptedHandler(response); var governor = new TestGovernor(); var budget = new RequestBudget(3);
        var error = await Assert.ThrowsAsync<SourceException>(() => new SourceHttp(new(handler), new RecordingDelay(), 20, governor, "youtube")
            .GetJsonAsync("https://example.test", budget, default));
        Assert.Equal("SourceCoolingDown", error.Code); Assert.Equal(retryAt.UtcDateTime, governor.Until);
        Assert.Equal(1, budget.Used); Assert.Single(handler.Urls); Assert.Equal(2, governor.Acquires);
    }

    [Fact]
    public async Task ForbiddenDoesNotRetryAndPreflightDenialConsumesNoBudget()
    {
        var handler = new ScriptedHandler(new HttpResponseMessage(HttpStatusCode.Forbidden)); var governor = new TestGovernor();
        var client = new SourceHttp(new(handler), new RecordingDelay(), 20, governor, "facebook");
        Assert.Equal("SourceAccessDenied", (await Assert.ThrowsAsync<SourceException>(() => client.GetJsonAsync("https://example.test", new(3), default))).Code);
        var budget = new RequestBudget(3);
        Assert.Equal("SourceCoolingDown", (await Assert.ThrowsAsync<SourceException>(() => client.GetJsonAsync("https://example.test", budget, default))).Code);
        Assert.Equal(0, budget.Used); Assert.Single(handler.Urls); Assert.Equal("AccessDenied", governor.Outcome);
    }

    [Fact]
    public void AdminPolicyRejectsUnknownFieldsUnsafeValuesAndWrongTypes()
    {
        Dictionary<string, JsonElement> Values(object value) => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(value))!;
        var valid = Values(new SourceGovernorPolicy());
        // API accepts web-cased policy keys only.
        valid = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize(new SourceGovernorPolicy(), Intelligence.Json))!;
        var canonical = SystemConfigService.Normalize("collection", valid);
        Assert.Equal(canonical, SystemConfigService.Normalize("collection", valid.Reverse().ToDictionary(x => x.Key, x => x.Value)));
        valid["requestsPerMinute"] = JsonSerializer.SerializeToElement(31);
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("collection", valid));
        valid["requestsPerMinute"] = JsonSerializer.SerializeToElement("20");
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("collection", valid));
        valid["requestsPerMinute"] = JsonSerializer.SerializeToElement(20); valid["bypass"] = JsonSerializer.SerializeToElement(true);
        Assert.Throws<ArgumentException>(() => SystemConfigService.Normalize("collection", valid));
    }

    private sealed class TestGovernor : ISourceGovernor
    {
        public int Acquires; public string? Outcome; public DateTime? Until;
        public Task<SourcePermit> AcquireAsync(string source, CancellationToken ct)
        {
            Acquires++; if (Outcome is "RateLimited" or "AccessDenied") throw new SourceException("SourceCoolingDown") { RetryAfterUtc = Until };
            return Task.FromResult<SourcePermit>(new TestPermit(this));
        }
        public Task<SourceGateSnapshot[]> ReadAsync(CancellationToken ct) => throw new NotSupportedException();
        private sealed class TestPermit(TestGovernor owner) : SourcePermit
        {
            public override void Observe(string outcome, DateTime? retryAfterUtc = null) { owner.Outcome = outcome; owner.Until = retryAfterUtc; }
            public override ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }
    }
}
