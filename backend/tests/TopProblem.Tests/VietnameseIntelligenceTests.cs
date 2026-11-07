using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class VietnameseIntelligenceTests
{
    [Fact] public void SharedNormalizationContractProtectsEvidenceAndIsIdempotent()
    {
        using var stream = typeof(VietnameseIntelligenceTests).Assembly.GetManifestResourceStream("vi-social-normalization.json")!;
        var rows = JsonSerializer.Deserialize<JsonElement[]>(stream)!;
        foreach (var row in rows)
        {
            var raw = row.GetProperty("raw").GetString()!;
            var expected = row.GetProperty("expected").GetString()!;
            var view = VietnameseText.Normalize(raw);
            Assert.Equal(expected, view.Text);
            Assert.Equal(expected, VietnameseText.Normalize(view.Text).Text);
            foreach (var edit in view.Edits) Assert.Equal(edit.Original, raw.Substring(edit.Start, edit.Length));
        }
    }

    [Theory]
    [InlineData("mik thanh toán 5$ xong cũng k đc nữa 😢", true, true)]
    [InlineData("tui không thanh toán được", true, true)]
    [InlineData("Tôi không bị lỗi", false, false)]
    [InlineData("Mình ko gặp vấn đề", false, false)]
    [InlineData("Tôi chưa mất tiền", false, false)]
    [InlineData("Nếu tôi thanh toán 5$ thì có được không?", false, false)]
    [InlineData("Mình trả 5$ ntn?", false, false)]
    [InlineData("Chắc hỏng rồi", false, false)]
    [InlineData("Tôi thắp hương chờ các cụ phù hộ :))", false, false)]
    [InlineData("Bạn ấy nói: “tôi mất 5 triệu vì lỗi”", false, false)]
    [InlineData("Mình đã mất 5 triệu. Làm sao đòi lại?", true, true)]
    [InlineData("Mình mất 3 giờ 😆", true, true)]
    [InlineData("Mình không bị lỗi nhưng mình mất 3 giờ", true, true)]
    [InlineData("I wait 30 minutes", true, true)]
    [InlineData("Mình nghĩ nên dùng thẻ khác", false, false)]
    [InlineData("Mình đã thử đổi thẻ", true, false)]
    public void QuestionsSpeculationDenialsAndHumorAreNotReportedFailures(string raw, bool experience, bool pain)
    {
        var cues = VietnameseSignals.Analyze(VietnameseText.Normalize(raw).Text);
        Assert.Equal(experience, cues.Experience); Assert.Equal(pain, cues.Pain);
    }

    [Fact] public void LinksAreNotAttributedAsQuotedSpeech()
    {
        Assert.False(VietnameseSignals.Analyze("https://example.com/loi").Quoted);
        Assert.True(VietnameseSignals.Analyze("Bạn ấy nói “tôi mất tiền”").Quoted);
    }

    [Fact] public void SelectionUsesTeencodeButDoesNotRewriteEvidenceOrInferBots()
    {
        var now = DateTime.UtcNow;
        var post = new Content { Id = "p", PostId = "p", Kind = "Post", Title = "Thanh toán dịch vụ", ExpiresUtc = now.AddHours(1) };
        var raw = "mik thanh toán 5$ xong cũng k đc nữa 😢";
        Content Row(string id, string text, int? score = null) => new() {
            Id = id, PostId = "p", ParentId = "p", Kind = "Comment", Body = text, Score = score, ExpiresUtc = now.AddHours(1)
        };
        var lived = Row("lived", raw, 0);
        var rows = new[] { lived, Row("question", "Nếu mình trả 5$ thì sao?", 9000), Row("joke", "Mình thắp hương chờ các cụ phù hộ :))", 100000) };
        var report = CommentQuality.Assess(post, rows, now);
        var selected = report.Comments.Single(c => c.ContentId == "lived");
        Assert.Contains("experience-candidate", selected.Roles);
        Assert.Contains("vi-teencode-normalized", selected.Reasons);
        Assert.All(report.Comments.Where(c => c.ContentId != "lived"), c => Assert.True(c.Priority < selected.Priority));
        Assert.Equal(raw, lived.Body);
        Assert.All(report.Comments, c => { Assert.Equal("Unknown", c.Authenticity); Assert.Null(c.Confidence); });
        SignalFilter.Apply(lived);
        Assert.Equal("Keep", lived.FilterDecision); Assert.Contains("PROBLEM_CANDIDATE", lived.SignalLabels); Assert.Equal(raw, lived.Body);
    }

    [Fact] public void CanonicalDuplicatesAndReplyContextDoNotBecomeIndependentExperience()
    {
        var now = DateTime.UtcNow;
        var post = new Content { Id = "p", PostId = "p", Kind = "Post", Title = "Bài gốc", ExpiresUtc = now.AddHours(1) };
        var rows = new[] { "mik ko dùng đc", "mình không dùng được", "mik cũng vậy" }.Select((body, i) => new Content {
            Id = "c" + i, PostId = "p", ParentId = i == 2 ? "c0" : "p", Kind = "Comment", Body = body, ExpiresUtc = now.AddHours(1)
        }).ToArray();
        var report = CommentQuality.Assess(post, rows, now);
        Assert.Equal(2, report.RepeatedComments);
        var reply = report.Comments.Single(c => c.ContentId == "c2");
        Assert.Contains("agreement-context-required", reply.Roles); Assert.DoesNotContain("experience-candidate", reply.Roles);
        Assert.Equal(new[] { "c0" }, reply.Ancestors);
    }

    [Fact] public async Task ProviderReceivesHintsButQuotesRemainOriginalTeencode()
    {
        const string raw = "mik thanh toán 5$ xong cũng k đc nữa 😢";
        var response = JsonSerializer.Serialize(new { overview = "Một lời kể", findings = new[] { new {
            title = "Khó dùng dịch vụ", observation = "Một người tự thuật", inference = "", hypothesis = "", validationStep = "Kiểm tra",
            evidence = new[] { new { quoteId = "s0:0" } }, counterEvidence = Array.Empty<object>()
        } } });
        var handler = new SequenceAiHandler("OpenAI", response);
        var provider = new AiProvider(new(handler), IntelligenceTests.Options(false));
        ResearchSource[] sources = [new("s0", "c", "p", "body", raw, "facebook", "p", null, null, false)];
        var result = await provider.SynthesizeAsync(new("Khó khăn khi thanh toán?"), sources,
            new ExtractionObserver(_ => Task.CompletedTask, (_, _, _) => Task.CompletedTask), default);
        Assert.Equal(raw, result.Findings[0].Evidence[0].Quote);
        ResearchAnswers.ValidateDraft(result, sources);
    }
}
