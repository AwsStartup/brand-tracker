using System.Net;
using System.Text;
using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class JevTriageTests
{
    private static IntelligenceOptions Options()
    {
        var o = IntelligenceTests.Options(false); o.Jev.Enabled = true; o.Jev.ApiKey = "test-typesafe-key"; return o;
    }
    [Fact]
    public async Task JevReplacesFirstCallAndPreservesGroundedEvidenceAndUsage()
    {
        var handler = new JevHandler(); var before = 0; long input = 0;
        var output = await new AiProvider(new(handler), Options()).ExtractAsync(IntelligenceTests.Context(), default,
            new(_ => {before++; return Task.CompletedTask;}, (i,o,_) => {input += i ?? 0; return Task.CompletedTask;}));
        Assert.Equal(2, before); Assert.Equal(2, handler.Calls); Assert.Equal(30, input); Assert.Equal(30, output.InputTokens);
        var problem = Assert.Single(output.Document.Problems); Assert.Equal("ReportsProblem",problem.Stance);
        Assert.Equal(IntelligenceTests.Rows()[1].Body, Assert.Single(problem.Evidence, e => e.ContentId == "fixture:c").Quote);
    }
    [Fact]
    public async Task LowConfidenceRequiresReviewWithoutExtraLlmCall()
    {
        var handler = new JevHandler { Confidence = .4 };
        var output = await new AiProvider(new(handler), Options()).ExtractAsync(IntelligenceTests.Context(), default);
        Assert.Equal("JevLowConfidence",output.ReviewReason); Assert.Empty(output.Document.Problems); Assert.Equal(1,handler.Calls);
    }
    [Theory]
    [InlineData("Other")]
    [InlineData("MetaInstruction")]
    [InlineData("GeneralDiscussion")]
    public async Task NonProblemActsAvoidGrounding(string act)
    {
        var handler = new JevHandler { Act=act };
        var output = await new AiProvider(new(handler), Options()).ExtractAsync(IntelligenceTests.Context(), default);
        Assert.Empty(output.Document.Problems); Assert.Null(output.ReviewReason); Assert.Equal(1,handler.Calls);
    }
    [Fact]
    public async Task InvalidOptionIsRejectedAfterRecordingUsage()
    {
        var handler = new JevHandler { Act="Fabricated" }; long input=0;
        var error=await Assert.ThrowsAsync<AnalysisException>(()=>new AiProvider(new(handler), Options()).ExtractAsync(IntelligenceTests.Context(),default,
            new(_=>Task.CompletedTask,(i,o,_)=>{input+=i??0;return Task.CompletedTask;})));
        Assert.Equal("InvalidJevResponse",error.Message);Assert.Equal(20,input);Assert.Equal(1,handler.Calls);
    }
    [Fact]
    public async Task RateLimitDoesNotRetryOrFallBackToPaidLlm()
    {
        var handler=new JevHandler {RateLimited=true};
        var error=await Assert.ThrowsAsync<AnalysisException>(()=>new AiProvider(new(handler),Options()).ExtractAsync(IntelligenceTests.Context(),default));
        Assert.Equal("JevHttp429",error.Message);Assert.Equal(1,handler.Calls);
    }
    [Fact]
    public void OptionalConfigurationDoesNotReuseExistingApiKey()
    {
        var options=IntelligenceTests.Options();Assert.True(options.Ready);
        options.Jev.Enabled=true;Assert.False(options.Ready);
        options.Jev.MinConfidence=double.NaN;Assert.Throws<InvalidOperationException>(options.Validate);
    }
    private sealed class JevHandler : HttpMessageHandler
    {
        public int Calls; public double Confidence=.95; public string Act="Report";public bool RateLimited;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken cancellationToken)
        {
            Calls++;var body=await request.Content!.ReadAsStringAsync(cancellationToken);
            using var json=JsonDocument.Parse(body);
            if(Calls==1)
            {
                Assert.Equal("https://api.typesafe.ai/v1/systemone",request.RequestUri!.ToString());
                Assert.Equal("test-typesafe-key",request.Headers.Authorization!.Parameter);
                Assert.Equal("choice",json.RootElement.GetProperty("questions").GetProperty("act").GetProperty("type").GetString());
                Assert.Equal("fixture:c",json.RootElement.GetProperty("state").GetProperty("anchor").GetProperty("id").GetString());
                if(RateLimited)return new(HttpStatusCode.TooManyRequests){Content=new StringContent("private-error")};
                var probabilities=json.RootElement.GetProperty("questions").GetProperty("act").GetProperty("criteria").EnumerateObject().ToDictionary(x=>x.Name,x=>x.Name==Act?1.0:0.0);
                return Response(new {model="jev-1.13.0",answers=new{act=new{type="choice",choice=Act,confidence=Confidence,probabilities}},usage=new{input_tokens=20,output_tokens=0}});
            }
            Assert.Equal("api.openai.com",request.RequestUri!.Host);Assert.Equal("test-key-never-real",request.Headers.Authorization!.Parameter);
            return Response(new{status="completed",output=new[]{new{type="message",content=new[]{new{type="output_text",text="""{"category":"Workflow","sentiment":"Negative","selfReported":true,"claims":[]}"""}}}},usage=new{input_tokens=10,output_tokens=5}});
        }
        private static HttpResponseMessage Response(object body)=>new(HttpStatusCode.OK){Content=new StringContent(JsonSerializer.Serialize(body),Encoding.UTF8,"application/json")};
    }
}
