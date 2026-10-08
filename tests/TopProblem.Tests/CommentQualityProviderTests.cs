using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class CommentQualityProviderTests
{
    [Theory]
    [InlineData("s0:399", false)]
    [InlineData("invented:0", true)]
    public async Task QuoteSelectionPreservesOriginalUnicodeAndRejectsUnknownIds(string id, bool reject)
    {
        var picked = JsonSerializer.Serialize(new { overview = "Một quan sát", findings = new[] { new {
            title = "Quan sát", observation = "Lời người viết", inference = "", hypothesis = "", validationStep = "Đọc ngữ cảnh",
            evidence = new[] { new { quoteId = id } }, counterEvidence = Array.Empty<object>()
        } } });
        var handler = new SequenceAiHandler("OpenAI", picked);
        var provider = new AiProvider(new(handler), IntelligenceTests.Options(false));
        ResearchSource[] sources = [new("s0", "c", "p", "body", new string('a', 399) + "😀 nguyên văn", "reddit", "p", null, null, false)];
        var observer = new ExtractionObserver(_ => Task.CompletedTask, (_, _, _) => Task.CompletedTask);
        if (reject) { await Assert.ThrowsAsync<AnalysisException>(() => provider.SynthesizeAsync(new("Câu hỏi"), sources, observer, default)); return; }
        var result = await provider.SynthesizeAsync(new("Câu hỏi"), sources, observer, default);
        ResearchAnswers.ValidateDraft(result, sources);
        Assert.Equal("😀 nguyên văn", result.Findings[0].Evidence[0].Quote);
    }

    [Fact] public async Task VietnameseContextBudgetAndProfilesFitSynthesisAndAudit()
    {
        var options = IntelligenceTests.Options(false);
        var post = new Content { Id = "p", PostId = "p", Kind = "Post", Title = "Bài gốc", ExpiresUtc = DateTime.UtcNow.AddHours(1) };
        var rows = Enumerable.Range(0, 96).Select(i => new Content {
            Id = "c" + i, PostId = "p", ParentId = "p", Body = "Tôi mất 3 giờ vì lỗi, đã thử đổi tài khoản nhưng không được.",
            Author = "person" + i, ExpiresUtc = DateTime.UtcNow.AddHours(1)
        }).ToArray();
        var report = CommentQuality.Assess(post, rows, DateTime.UtcNow);
        var sources = report.Comments.Select((a, i) => new ResearchSource("s" + i, a.ContentId, "p", "body",
            new string('ệ', 270), "reddit", "p", null, null, false, a)).ToArray();
        var response = JsonSerializer.Serialize(new { status = "completed", output = new[] { new { type = "message", content = new[] { new {
            type = "output_text", text = JsonSerializer.Serialize(new ResearchDraft("", []), Intelligence.Json)
        } } } }, usage = new { input_tokens = 1, output_tokens = 1 } });
        var handler = new AiTestHandler(response); var provider = new AiProvider(new(handler), options);
        var calls = 0; var observer = new ExtractionObserver(_ => { calls++; return Task.CompletedTask; }, (_, _, _) => Task.CompletedTask);
        await provider.SynthesizeAsync(new("Khó khăn khi dùng AWS?", "feedback", "AWS"), sources, observer, default);
        var input = JsonDocument.Parse(handler.Body!).RootElement.GetProperty("input").GetString()!;
        Assert.True(input.Length < 110000); Assert.Contains(new string('ệ', 270), input);
        Assert.DoesNotContain("engagementPercentile", input); Assert.DoesNotContain("priority", input);
        Assert.Contains("authorKey", input); Assert.Contains("unvalidated-rules-not-evidence", input); Assert.Equal(1, calls);
    }
}
