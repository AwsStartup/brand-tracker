using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchProviderTests
{
    [Theory]
    [InlineData("OpenAI")]
    [InlineData("Gemini")]
    public async Task ThreeStageContractsUseOriginalSourcesAndRecordUsage(string provider)
    {
        var options = IntelligenceTests.Options(false); options.Extraction.Provider = provider;
        var draft = """{"overview":"Có khó khăn nhập đơn.","findings":[{"title":"Nhập đơn","observation":"Người viết nhập thủ công.","inference":"","hypothesis":"","validationStep":"Phỏng vấn","evidence":[{"quoteId":"s0:0"}],"counterEvidence":[]}]}""";
        var handler = new SequenceAiHandler(provider, """{"ids":["p"]}""", draft, """{"overviewSupported":true,"supportedFindings":[0]}""");
        var model = new AiProvider(new(handler), options); var calls = 0; long input = 0;
        var observer = new ExtractionObserver(_ => { calls++; return Task.CompletedTask; }, (i, _, _) => { input += i ?? 0; return Task.CompletedTask; });
        var question = new ResearchQuestion("Khó khăn nhập đơn?", Focus: "Cửa hàng nhỏ");
        ResearchSource[] sources = [new("s0", "c", "p", "body", "Tôi nhập đơn thủ công.", "reddit", "p", null, null, false)];
        Assert.Equal("p", Assert.Single(await model.SelectAsync(question, [new("p", "Đơn hàng", "Cửa hàng", "reddit", "shops")], observer, default)));
        var result = await model.SynthesizeAsync(question, sources, observer, default); ResearchAnswers.ValidateDraft(result, sources);
        Assert.True((await model.VerifyAsync(question, sources, result, observer, default)).OverviewSupported);
        Assert.Equal(3, calls); Assert.Equal(30, input);
        using var body = JsonDocument.Parse(handler.Bodies[1]);
        var schema = provider == "OpenAI" ? body.RootElement.GetProperty("text").GetProperty("format").GetProperty("schema") : body.RootElement.GetProperty("generationConfig").GetProperty("responseJsonSchema");
        var quoteIds = schema.GetProperty("properties").GetProperty("findings").GetProperty("items").GetProperty("properties").GetProperty("evidence").GetProperty("items").GetProperty("properties").GetProperty("quoteId").GetProperty("enum");
        Assert.Equal("s0:0", Assert.Single(quoteIds.EnumerateArray()).GetString());
        Assert.Equal("Tôi nhập đơn thủ công.", result.Findings[0].Evidence[0].Quote);
    }
    [Fact] public async Task InvalidSelectionCannotReferToUnseenConversation()
    {
        var provider = new AiProvider(new(new SequenceAiHandler("OpenAI", """{"ids":["not-in-catalog"]}""")), IntelligenceTests.Options(false));
        var observer = new ExtractionObserver(_ => Task.CompletedTask, (_, _, _) => Task.CompletedTask);
        await Assert.ThrowsAsync<AnalysisException>(() => provider.SelectAsync(new("Question"), [new("p", "Title", "Text", "reddit", null)], observer, default));
    }
}
