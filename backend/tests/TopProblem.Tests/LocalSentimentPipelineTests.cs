using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public sealed class LocalSentimentPipelineTests
{
    private static LocalSentimentOptions Options(bool enabled = true) => new()
    {
        Enabled = enabled,
        Token = new string('s', 36),
        Endpoint = "http://127.0.0.1:5192"
    };

    [Theory]
    [InlineData(".", "SkipAnalysis", "social-placeholder")]
    [InlineData("chấm", "SkipAnalysis", "social-placeholder")]
    [InlineData("check ib", "SkipAnalysis", "social-placeholder")]
    [InlineData("Số may mắn 482, tham gia minigame", "SkipAnalysis", "giveaway-entry")]
    [InlineData("Mua ngay tại https://s.shopee.vn/abc123xyz", "SkipAnalysis", "promo-spam")]
    [InlineData("Mạng FPT dạo này chậm quá không vào được", "Keep", null)]
    [InlineData("Đồ uống ngon nhưng nhân viên phục vụ chậm", "Keep", null)]
    public void SignalFilterDropsSocialSpamWhilePreservingRealFeedback(string body, string expectedDecision, string? expectedReason)
    {
        var content = new Content
        {
            Id = "facebook:c1",
            ExternalId = "c1",
            PostId = "facebook:p1",
            ParentId = "facebook:p1",
            Source = "facebook",
            Kind = "Comment",
            Body = body,
            Availability = "Available",
            ExpiresUtc = DateTime.UtcNow.AddHours(2)
        };
        var result = SignalFilter.Evaluate(content);
        Assert.Equal(expectedDecision, result.Decision);
        if (expectedReason != null) Assert.Contains(expectedReason, result.Reasons);
    }

    [Fact]
    public async Task SentimentHealthValidatesModelAndCachesBoundedProbe()
    {
        var calls = 0;
        var handler = new FakeHttpHandler((req, _) =>
        {
            calls++;
            Assert.Equal("http://127.0.0.1:5192/health", req.RequestUri!.AbsoluteUri);
            Assert.Equal(Options().Token, req.Headers.GetValues("X-Sentiment-Token").Single());
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new { ready = true, model = CorpusSentimentIndex.Model })
            });
        });

        using var health = new SentimentHealth(new HttpClient(handler), Options(), TimeProvider.System);
        var first = await health.ReadAsync(default);
        var second = await health.ReadAsync(default);
        Assert.True(first.Ready);
        Assert.Equal("Ready", first.State);
        Assert.Equal(1, calls);
        Assert.Equal(first, second);
    }

    [Theory]
    [InlineData("{\"model\":\"wrong\",\"results\":[]}")]
    [InlineData("{\"model\":\"5CD-AI/Vietnamese-Sentiment-visobert+cardiffnlp/twitter-roberta-base-sentiment-latest/int8-polarity-v1\",\"results\":[{\"id\":\"foreign\",\"language\":\"vi\",\"sentiment\":\"Negative\",\"binaryPolarity\":\"Negative\",\"isPolarized\":true,\"negativeScore\":0.9,\"positiveScore\":0.1,\"neutralScore\":0.0,\"maxNegativeScore\":0.9,\"maxPositiveScore\":0.1,\"confidence\":0.9,\"polarityConfidence\":0.9,\"clauseMixed\":false,\"needsReview\":false}]}")]
    [InlineData("{\"model\":\"5CD-AI/Vietnamese-Sentiment-visobert+cardiffnlp/twitter-roberta-base-sentiment-latest/int8-polarity-v1\",\"results\":[{\"id\":\"c1\",\"language\":\"vi\",\"sentiment\":\"Negative\",\"binaryPolarity\":\"Negative\",\"isPolarized\":true,\"negativeScore\":1.5,\"positiveScore\":0.1,\"neutralScore\":0.0,\"maxNegativeScore\":0.9,\"maxPositiveScore\":0.1,\"confidence\":0.9,\"polarityConfidence\":0.9,\"clauseMixed\":false,\"needsReview\":false}]}")]
    public async Task ClientRejectsMismatchedModelForeignIdsOrOutOfBoundsScores(string rawBody)
    {
        var handler = new FakeHttpHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(rawBody, Encoding.UTF8, "application/json")
        }));
        var client = new LocalSentimentClient(new HttpClient(handler), Options());
        await Assert.ThrowsAsync<AnalysisException>(() => client.ClassifyAsync([new("c1", "Mạng chậm")], default));
    }

    [SqlFact]
    public async Task SentimentIndexPersistsInvalidatesOnContentChangeAndFeedsPreAiCostGate()
    {
        await using var f = await SqlTestDb.CreateAsync();
        var now = DateTime.UtcNow;
        var post = new Content
        {
            Id = "youtube:p1", ExternalId = "p1", PostId = "youtube:p1", Source = "youtube", Kind = "Post",
            Title = "Đánh giá dịch vụ FPT", Body = "Mời chia sẻ trải nghiệm", Availability = "Available", ExpiresUtc = now.AddHours(2)
        };
        var praise = new Content
        {
            Id = "youtube:c_praise", ExternalId = "c_praise", PostId = post.Id, ParentId = post.Id, Source = "youtube", Kind = "Comment",
            Body = "Nhân viên hỗ trợ rất nhiệt tình, mạng chạy nhanh ổn định tuyệt vời!", Availability = "Available", ExpiresUtc = now.AddHours(2)
        };
        var complaint = new Content
        {
            Id = "youtube:c_pain", ExternalId = "c_pain", PostId = post.Id, ParentId = post.Id, Source = "youtube", Kind = "Comment",
            Body = "Tôi mất 2 giờ vì mạng rớt liên tục, gọi tổng đài không ai nghe máy", Availability = "Available", ExpiresUtc = now.AddHours(2)
        };
        SignalFilter.Apply(post); SignalFilter.Apply(praise); SignalFilter.Apply(complaint);
        f.Db.Contents.AddRange(post, praise, complaint);
        await f.Db.SaveChangesAsync();

        var classifier = new FakeSentimentClassifier();
        var index = new CorpusSentimentIndex(f.Db, classifier, Options());
        var batch = await index.SyncBatchAsync(null, 32, default);
        Assert.Equal(3, batch.Updated);

        // Verify FeedbackReview exposes suggestion while keeping human sentiment Unknown.
        var user = await new AccountService(f.Db, new(f.Db, new())).Register(new(Guid.NewGuid() + "@example.test", "Analyst", "review-sentiment-pass-123"), default, "Admin");
        var brand = Guid.NewGuid();
        await new CrmService(f.Db).SaveBrand(brand, user.Id, new("FPT"), default);
        await WorkspaceContentFixture.Grant(f.Db, user.Id, post.Id);
        WorkspaceContentAccess.Bind(f.Db, await WorkspaceContentAccess.DefaultAsync(f.Db, user.Id, default), user.Id);

        var reviewRead = JsonSerializer.SerializeToElement(await new FeedbackReviewService(f.Db, new(f.Db), index).Read(user.Id, post.Id, brand, 0, default), Intelligence.Json);
        var painRow = reviewRead.GetProperty("rows").EnumerateArray().Single(r => r.GetProperty("id").GetString() == complaint.Id);
        Assert.Equal("Unknown", painRow.GetProperty("sentiment").GetString());
        Assert.Equal("Negative", painRow.GetProperty("suggestedSentiment").GetString());
        Assert.Equal("Negative", painRow.GetProperty("suggestedBinaryPolarity").GetString());

        // Verify ThreadIntelligence skips paid LLM extraction on pure high-confidence praise!
        var extractorCalls = new List<string>();
        var extractor = new RecordingExtractor(extractorCalls);
        var intelOptions = IntelligenceTests.Options(false);
        var intelligence = new ThreadIntelligence(f.Db, intelOptions, extractor, new TestIntelligenceModel(), index, Options());
        var run = await intelligence.SubmitAsync(post.Id, new AnalyzeRequest(10), "sent-gate-1", default);
        await intelligence.RunAsync(run.Id, default);

        Assert.DoesNotContain(praise.Id, extractorCalls);
        Assert.Contains(complaint.Id, extractorCalls);

        // Verify ContentStore invalidates stored sentiment when comment body is edited.
        var store = new ContentStore(f.Db);
        var edited = new Content
        {
            Id = complaint.Id, ExternalId = complaint.ExternalId, PostId = post.Id, ParentId = post.Id, Source = "youtube", Kind = "Comment",
            Body = "Đã được kỹ thuật xuống sửa xong, giờ mạng ổn rồi", Availability = "Available", ExpiresUtc = now.AddHours(2)
        };
        SignalFilter.Apply(edited);
        await store.UpsertAsync(edited, default);
        await f.Db.SaveChangesAsync();
        Assert.False(await f.Db.Set<ContentSentimentAssessment>().IgnoreQueryFilters().AnyAsync(a => a.ContentId == complaint.Id));
    }

    [Fact]
    public void PlaybookBuilderExtractsStructuredCrmActionsAndArea()
    {
        var assessment = new CommentAssessment("c1", "c1", "auth1", 45, "Candidate", "Negative", "Unknown",
            ["pain-candidate", "experience-candidate"], 2, 2, 1, 1, true, [], 0, 12, 0.8, "dup1", 1,
            ["cost-or-time-detail", "local-sentiment-negative"], Confidence: 0.94, BinaryPolarity: "Negative", NegativeScore: 0.94, PositiveScore: 0.03);
        ResearchSource[] sources =
        [
            new("s0", "c1", "p1", "body", "Gọi tổng đài CSKH chờ 40 phút không gặp được nhân viên hỗ trợ.", "facebook", "p1", null, DateTime.UtcNow, false, assessment)
        ];
        var draft = new ResearchFindingDraft(
            "Tổng đài hỗ trợ quá tải giờ cao điểm",
            "Người dùng phản ánh phải chờ 40 phút khi gọi tổng đài.",
            "Thiếu điều phối hàng đợi cuộc gọi giờ cao điểm.",
            "Bổ sung callback tự động khi chờ quá 3 phút; mở kênh báo hỏng nhanh trên ứng dụng",
            "Đo tỷ lệ cuộc gọi nhỡ và thời gian chờ trung bình trong 14 ngày",
            [new("s0", "Gọi tổng đài CSKH chờ 40 phút")],
            []);

        var playbook = RemediationPlaybookBuilder.Build(draft, sources)!;
        Assert.Equal("CustomerSupport", playbook.ImpactArea);
        Assert.Contains("CSKH", playbook.SuggestedOwnerRole);
        Assert.True(playbook.Actions.Length >= 2);
        Assert.Equal(1, playbook.NegativeEvidenceCount);
    }

    private sealed class FakeHttpHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> fn) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) => fn(request, cancellationToken);
    }

    private sealed class FakeSentimentClassifier : ILocalSentimentClassifier
    {
        public Task<LocalSentimentBatchResult> ClassifyAsync(LocalSentimentItem[] items, CancellationToken ct)
        {
            var results = items.Select(i =>
            {
                var isPraise = i.Text.Contains("nhiệt tình", StringComparison.OrdinalIgnoreCase) || i.Text.Contains("tuyệt vời", StringComparison.OrdinalIgnoreCase);
                return isPraise
                    ? new LocalSentimentPrediction(i.Id, "vi", "Positive", "Positive", true, 0.01, 0.96, 0.03, 0.01, 0.96, 0.96, 0.99, false, false)
                    : new LocalSentimentPrediction(i.Id, "vi", "Negative", "Negative", true, 0.95, 0.02, 0.03, 0.95, 0.02, 0.95, 0.98, false, false);
            }).ToArray();
            return Task.FromResult(new LocalSentimentBatchResult(CorpusSentimentIndex.Model, results));
        }
    }

    private sealed class RecordingExtractor(List<string> seenAnchors) : IProblemExtractor
    {
        public Task<ExtractionResponse> ExtractAsync(ConversationContext context, CancellationToken token)
        {
            seenAnchors.Add(context.AnchorId);
            var anchor = context.Parts.Single(p => p.Id == context.AnchorId);
            var body = anchor.Body ?? anchor.Title ?? "Vấn đề";
            var quote = body[..Math.Min(body.Length, 40)];
            var draft = new MentionDraft(
                quote, "Reliability", null, null, null, "ReportsProblem", "Negative", true,
                [new QuoteDraft(anchor.Id, anchor.Body != null ? "body" : "title", quote)], []);
            return Task.FromResult(new ExtractionResponse(new([draft]), 10, 5));
        }
    }
}
