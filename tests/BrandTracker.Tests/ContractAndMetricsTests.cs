using System.Text;
using System.Text.Json;
using BrandTracker.Application;
using BrandTracker.Domain;

namespace BrandTracker.Tests;

public sealed class ContractAndMetricsTests
{
    private static readonly Guid Tenant = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid Brand = Guid.Parse("22222222-2222-2222-2222-222222222222");
    private static readonly ProcessingScope Scope = new(Tenant, Brand, Guid.NewGuid());
    private static string Fixture(string path) => Path.Combine(AppContext.BaseDirectory, "fixtures", path);
    private static IngestionEnvelope Envelope() => IngestionContract.Parse(File.ReadAllBytes(Fixture("synthetic/valid-envelope.json")));
    private static EffectiveAnnotation[] Annotations() => JsonSerializer.Deserialize<EffectiveAnnotation[]>(File.ReadAllBytes(Fixture("synthetic/annotations.json")), IngestionContract.JsonOptions)!;

    [Fact]
    public void ValidFixtureBindsOnlyToServerScopeAndKeepsNegativeAndNullScores()
    {
        var bound = IngestionContract.Bind(Scope, Envelope());
        Assert.Equal(Tenant, bound.Scope.TenantId);
        Assert.Equal(-2, bound.Envelope.Documents[2].Score);
        Assert.Null(bound.Envelope.Documents[3].Score);
        Assert.All(bound.Envelope.Documents, d => Assert.Equal(DataOrigin.Synthetic, d.Provenance.Origin));
    }

    [Theory]
    [InlineData("client-tenant.json")]
    [InlineData("observed-null.json")]
    [InlineData("missing-parent.json")]
    public void RejectInvalidBoundaryFixtures(string fixture) =>
        Assert.ThrowsAny<Exception>(() => IngestionContract.Parse(File.ReadAllBytes(Fixture("invalid/" + fixture))));

    [Fact]
    public void RejectMissingRequiredPropertyAndNumericEnum()
    {
        var json = File.ReadAllText(Fixture("synthetic/valid-envelope.json"));
        Assert.Throws<JsonException>(() => IngestionContract.Parse(Encoding.UTF8.GetBytes(json.Replace("\"schemaVersion\": \"1.0\",", ""))));
        Assert.Throws<JsonException>(() => IngestionContract.Parse(Encoding.UTF8.GetBytes(json.Replace("\"company\"", "0"))));
    }

    [Fact]
    public void RejectCyclesEvenWhenContextMissingIsSet()
    {
        var envelope = Envelope();
        var docs = envelope.Documents.ToArray();
        docs[1] = docs[1] with { Kind = DocumentKind.Reply, ParentExternalId = docs[3].ExternalId };
        Assert.Throws<ArgumentException>(() => IngestionContract.Validate(envelope with { Documents = docs }));
    }

    [Fact]
    public void RejectDuplicateIdsDeletedTextAndFalseComplete()
    {
        var envelope = Envelope();
        Assert.Throws<ArgumentException>(() => IngestionContract.Validate(envelope with { Documents = [.. envelope.Documents, envelope.Documents[0]] }));
        Assert.Throws<ArgumentException>(() => IngestionContract.Validate(envelope with { Documents = [envelope.Documents[0] with { IsDeleted = true }] }));
        Assert.Throws<ArgumentException>(() => IngestionContract.Validate(envelope with { Coverage = new(true, StopReason.MoreChildren, []) }));
    }

    [Fact]
    public void CountsOnlyDistinctRelevantCommentsAndKeepsUnknownOutsideDenominator()
    {
        var annotations = Annotations();
        var result = MetricCalculator.Calculate(Scope, Envelope().Query, "golden-v1", [.. annotations, annotations[1]]);
        Assert.Equal(1, result.Posts);
        Assert.Equal(5, result.Classified);
        Assert.Equal(1, result.Positive);
        Assert.Equal(2, result.Negative);
        Assert.Equal(1, result.Mixed);
        Assert.Equal(1, result.Unknown);
        Assert.Equal(.2m, result.PositiveShare);
        Assert.Equal(.4m, result.NegativeShare);
    }

    [Fact]
    public void ZeroDenominatorReturnsNullAndPendingIsSeparate()
    {
        var annotation = Annotations()[1];
        var result = MetricCalculator.Calculate(Scope, Envelope().Query, "golden-v1", [annotation with { PendingReview = true }]);
        Assert.Null(result.PositiveShare);
        Assert.Null(result.NegativeShare);
        Assert.Equal(1, result.PendingReview);
        Assert.Equal(0, result.Unknown);
    }

    [Fact]
    public void RejectCrossTenantBrandVersionAndConflictingRevision()
    {
        var annotation = Annotations()[1];
        foreach (var invalid in new[] { annotation with { TenantId = Guid.NewGuid() }, annotation with { BrandId = Guid.NewGuid() }, annotation with { AnalysisVersion = "other" } })
            Assert.Throws<ArgumentException>(() => MetricCalculator.Calculate(Scope, Envelope().Query, "golden-v1", [invalid]));
        Assert.Throws<ArgumentException>(() => MetricCalculator.Calculate(Scope, Envelope().Query, "golden-v1", [annotation, annotation with { Revision = 2 }]));
    }

    [Fact]
    public void ExcludesDeletedIrrelevantUnknownDateAndExclusiveWindowEnd()
    {
        var annotation = Annotations()[1];
        var window = Envelope().Query;
        var items = new[] { annotation with { DocumentId = "1", Deleted = true }, annotation with { DocumentId = "2", Relevant = false },
            annotation with { DocumentId = "3", PublishedAtUtc = null }, annotation with { DocumentId = "4", PublishedAtUtc = window.ToUtc } };
        Assert.Equal(0, MetricCalculator.Calculate(Scope, window, "golden-v1", items).Classified);
    }
}
