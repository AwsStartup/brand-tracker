using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class SourceGovernorRetryAfterTests
{
    [Fact]
    public void ExplicitUnavailableDeadlineIsSharedWithoutInventingAPauseForMissingHeaders()
    {
        var now = DateTime.UtcNow; var retry = now.AddHours(1);
        Assert.Equal(retry, SourceGovernorRules.PauseUntil("Unavailable", now, retry, new SourceGovernorPolicy()));
        Assert.Null(SourceGovernorRules.PauseUntil("Unavailable", now, null, new SourceGovernorPolicy()));
        Assert.Null(SourceGovernorRules.PauseUntil("Unavailable", now, now.AddSeconds(-1), new SourceGovernorPolicy()));
        Assert.Null(SourceGovernorRules.PauseUntil("Success", now, retry, new SourceGovernorPolicy()));
    }
}
