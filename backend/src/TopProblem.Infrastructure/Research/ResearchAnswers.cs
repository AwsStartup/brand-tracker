using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// First bounded vertical slice: semantic selection -> grounded synthesis -> semantic audit.
// Raw conversations are usable even when the legacy per-comment extraction has never run.
public sealed partial class ResearchAnswers(ProblemDbContext db, IResearchSynthesizer model, ResearchRetrieval retrieval,
    CommentQualityPolicy? qualityPolicy = null, CorpusSentimentIndex? sentimentIndex = null,
    AnalysisPipelinePolicy? pipelinePolicy = null)
{
    private AnalysisPipelinePolicy Pipe => pipelinePolicy ?? AnalysisPipelinePolicy.Default;
    public const string Version = "brandtracker-answer-v9-brand-remedies";
    public static string RequestHash(ResearchQuestion question) => Intelligence.Hash(Version + JsonSerializer.Serialize(question, Intelligence.Json));
    public static ResearchAnswer ScopeAnswer(ResearchPlan plan) => new(null, "needs_scope", plan.Message, plan, [],
        new(0, 0, 0, 0, 0, 0, false), [], new(0, 0, 0, false), DateTime.UtcNow);

    public async Task<ResearchAnswer> ExecuteAsync(ResearchAnswerRun run, ResearchPlan plan, CancellationToken ct)
    {
        if (plan.Scope.ReviewSnapshotId != null) return await ExecuteReviewedAsync(run, plan, ct);
        var now = DateTime.UtcNow;
        var q = plan.Scope;
        var retrieved = await retrieval.RetrieveAsync(q, async token =>
        {
            var changed = await db.ResearchAnswerRuns.Where(r => r.Id == run.Id && r.State == "Running" && r.ExpiresUtc > DateTime.UtcNow && r.EmbeddingRequests == 0)
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.EmbeddingRequests, 1), token);
            if (changed == 0) throw new AnalysisException("ResearchStopped");
        }, ct);
        now = DateTime.UtcNow;
        var posts = retrieved.Posts; var count = retrieved.AvailablePosts;
        var trace = retrieved.Trace! with { CommentMethod = (qualityPolicy ?? new()).Method() };
        await ResearchTrace.SaveAsync(db, run.Id, trace, ct);
        var dependencies = posts.ToDictionary(c => c.Id, StringComparer.Ordinal);
        var catalog = new List<ResearchCatalogItem>();
        var traceExamples = new List<TraceSeed>();
        foreach (var post in posts)
        {
            var popular = await db.Contents.AsNoTracking().Where(c => c.PostId == post.Id && c.Source == post.Source && c.Kind == "Comment" && c.Availability == "Available" && c.ExpiresUtc > now)
                .OrderByDescending(c => c.Score).ThenBy(c => c.Id).Take(2).ToArrayAsync(ct);
            var examples = retrieved.Seeds.Where(c => c.PostId == post.Id && c.Source == post.Source && c.Kind == "Comment").Concat(popular).DistinctBy(c => c.Id).Take(4).ToArray();
            for (var i = 0; i < examples.Length; i++)
            {
                var c = examples[i]; dependencies[c.Id] = c;
                traceExamples.Add(new(c.Id, post.Id, c.Version, ContentRevisions.Observation(c), i + 1, ["catalog-example"]));
            }
            catalog.Add(new(post.Id, Clip(post.Title, 180), ResearchRetrieval.Excerpt(post.Body, q, 240) + "\n" +
                string.Join("\n", examples.Select(c => ResearchRetrieval.Excerpt(c.Body, q, 220))), post.Source, post.Community));
        }
        if (posts.Length > 0)
        {
            trace = trace with { Stage = "CatalogPrepared", CatalogExamples = traceExamples.ToArray() };
            await ResearchTrace.SaveAsync(db, run.Id, trace, ct);
        }
        await StoreDependencies(run, dependencies.Values, ct);
        var coverage = new ResearchCoverage(count, posts.Length, 0, 0, 0, 0, count > posts.Length, Retrieval: retrieved.Info);
        if (posts.Length == 0) return await Finish(run, plan, [], "Chưa có hội thoại còn hiệu lực trong phạm vi này.", coverage,
            ["Bổ sung bài viết đúng lĩnh vực hoặc doanh nghiệp; kiểm tra nguồn và khoảng thời gian đã chọn."], ct);

        var observer = new ExtractionObserver(async token =>
        {
            var changed = await db.ResearchAnswerRuns.Where(r => r.Id == run.Id && r.State == "Running" && r.ExpiresUtc > DateTime.UtcNow && r.ProviderCalls < 3)
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.ProviderCalls, r => r.ProviderCalls + 1), token);
            if (changed == 0) throw new AnalysisException("ResearchStopped");
        }, async (input, output, token) =>
            await db.ResearchAnswerRuns.Where(r => r.Id == run.Id).ExecuteUpdateAsync(p => p
                .SetProperty(r => r.InputTokens, r => r.InputTokens + (input ?? 0))
                .SetProperty(r => r.OutputTokens, r => r.OutputTokens + (output ?? 0))
                .SetProperty(r => r.UsageIncomplete, r => r.UsageIncomplete || input == null || output == null), token));
        var chosen = await model.SelectAsync(q, catalog.ToArray(), observer, ct);
        if (chosen == null || chosen.Length > 4 || chosen.Any(id => !posts.Any(p => p.Id == id))) throw new AnalysisException("InvalidResearchSelection");
        var selected = posts.Where(p => chosen.Contains(p.Id)).Take(Pipe.MaxCandidatePosts).ToArray();
        trace = trace with { Stage = "CatalogSelected", Posts = trace.Posts.Select(p => p.CatalogRank == null ? p :
            p with { Decision = chosen.Contains(p.Id) ? "SelectedByModel" : "NotSelectedByModel" }).ToArray() };
        await ResearchTrace.SaveAsync(db, run.Id, trace, ct);
        if (selected.Length == 0) return await Finish(run, plan, [], "Chưa tìm thấy hội thoại phù hợp để trả lời câu hỏi này.", coverage,
            ["Các bài trong cửa sổ khảo sát chưa đủ liên quan. Bổ sung bài đúng chủ đề hoặc chọn một phạm vi khác."], ct);

        var anchors = new List<Content>(); var availableComments = 0;
        var selections = new Dictionary<string, string>(StringComparer.Ordinal);
        var assessments = new Dictionary<string, CommentAssessment>();
        var inspected = new Dictionary<string, Content>(); var poolLimited = false;
        var traceComments = new List<TraceComment>();
        var brandProfile = await PreAiFilterPipeline.ResolveApprovedBrandProfileAsync(db, q.Focus, ct);
        var totalSkippedNoise = 0; var totalBrandExcluded = 0;
        var allLocalSentiments = new Dictionary<string, LocalSentimentHint>(StringComparer.Ordinal);
        var allSemDuplicates = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var post in selected)
        {
            var comments = db.Contents.AsNoTracking().Where(c => c.PostId == post.Id && c.Source == post.Source && c.Kind == "Comment" && c.Availability == "Available" && c.ExpiresUtc > now);
            availableComments += await comments.CountAsync(ct);
            // CPU-only scan before the paid model. Bounded, explicitly disclosed for very large threads.
            var rawPool = await comments.OrderBy(c => c.Id).Take(2001).ToArrayAsync(ct);
            poolLimited |= rawPool.Length > 2000;
            var seeds = retrieved.Seeds.Where(c => c.PostId == post.Id && c.Source == post.Source && c.Kind == "Comment" && Intelligence.Available(c, now)).ToArray();
            var seedSet = seeds.Select(c => c.Id).ToHashSet(StringComparer.Ordinal);
            var candidatesPool = rawPool.Take(2000).Concat(seeds).DistinctBy(c => c.Id).ToArray();
            var hygienePool = candidatesPool.Where(c => seedSet.Contains(c.Id) || SignalFilter.Evaluate(c, Pipe).Decision != "SkipAnalysis").ToArray();
            totalSkippedNoise += candidatesPool.Length - hygienePool.Length;
            var pool = PreAiFilterPipeline.FilterByBrandIdentity(brandProfile, post, hygienePool, out var brandExcluded, out _, Pipe);
            totalBrandExcluded += brandExcluded;
            if (pool.Length == 0 && hygienePool.Length > 0) pool = hygienePool;
            var rawLocalSentiments = Pipe.LocalSentimentEnabled && sentimentIndex != null ? await sentimentIndex.ReadOrClassifyAsync(pool, ct) : null;
            var localSentiments = PreAiFilterPipeline.ApplySentimentPolicy(rawLocalSentiments, Pipe);
            if (localSentiments != null) foreach (var kv in localSentiments) allLocalSentiments[kv.Key] = kv.Value;
            var semDups = await PreAiFilterPipeline.SemanticDuplicateGroupsAsync(db, post, pool, ct, Pipe);
            foreach (var kv in semDups) allSemDuplicates[kv.Key] = kv.Value;
            var quality = CommentQuality.Assess(post, pool, now, qualityPolicy,
                localSentiments is { Count: > 0 } ? localSentiments : null,
                semDups.Count > 0 ? semDups : null,
                Pipe);
            foreach (var a in quality.Comments) assessments[a.ContentId] = a;
            foreach (var c in pool) inspected[c.Id] = c;
            var perPostLimit = Math.Clamp(Pipe.MaxSampledComments / Math.Max(1, selected.Length), 6, 48);
            foreach (var pick in ResearchBranches.Select(quality, inspected, Pipe.IsDefault ? 24 : perPostLimit, seeds.Select(c => c.Id)))
            { anchors.Add(inspected[pick.ContentId]); selections[pick.ContentId] = pick.Selection; }
            var picks = anchors.Where(c => c.PostId == post.Id).Select(c => c.Id).ToArray();
            foreach (var a in quality.Comments)
            {
                var c = inspected[a.ContentId];
                var rank = Array.IndexOf(picks, c.Id);
                traceComments.Add(new(c.Id, post.Id, c.Version, ContentRevisions.Observation(c), a.Priority, a.Roles,
                    a.ContextComplete, rank >= 0 ? rank + 1 : null, rank >= 0 ? selections[c.Id] : "NotSelectedBySampler",
                    new(a.Specificity, a.Experience, a.Reasoning, a.Actionability, a.BranchId, a.ReplyCount,
                        a.DuplicateCount, a.EngagementCount, a.EngagementPercentile, a.Reasons, a.Method)));
            }
        }
        var selectedPostIds = selected.Select(p => p.Id).ToArray();
        bool Related(Content child, Content parent) => child.Source == parent.Source && child.Id != parent.Id &&
            (parent.Kind == "Post" ? parent.Id == child.PostId : parent.Kind == "Comment" && parent.PostId == child.PostId);
        var sourceRows = selected.Concat(anchors).DistinctBy(c => c.Id).ToDictionary(c => c.Id);
        var frontier = anchors.ToArray();
        for (var depth = 0; depth < CommentQuality.MaxAncestors && frontier.Length > 0; depth++)
        {
            var ids = frontier.Select(c => c.ParentId).Where(id => id != null && !sourceRows.ContainsKey(id)).Distinct().ToArray();
            if (ids.Length == 0) break;
            var found = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id) && selectedPostIds.Contains(c.PostId!) &&
                c.Availability == "Available" && c.ExpiresUtc > now).ToArrayAsync(ct);
            frontier = found.Where(p => frontier.Any(c => c.ParentId == p.Id && Related(c, p))).ToArray();
            foreach (var p in frontier) sourceRows[p.Id] = p;
        }
        // The scan and fetched ancestors form the structural map; only packed source text reaches the model.
        var branchRows = inspected.Concat(sourceRows).GroupBy(x => x.Key).ToDictionary(g => g.Key, g => g.Last().Value);
        foreach (var post in selected)
            foreach (var a in CommentQuality.Assess(post, branchRows.Values, now, qualityPolicy,
                allLocalSentiments.Count > 0 ? allLocalSentiments : null,
                allSemDuplicates.Count > 0 ? allSemDuplicates : null,
                Pipe).Comments) assessments[a.ContentId] = a;
        var anchorIds = anchors.Select(c => c.Id).ToHashSet(StringComparer.Ordinal);
        var missingContext = false;
        var sources = new List<ResearchSource>(); var added = new HashSet<string>(); var remaining = 26000;
        void Add(Content c, int limit)
        {
            foreach (var field in new[] { "title", "body" })
            {
                var text = field == "title" ? c.Title : c.Body;
                if (string.IsNullOrWhiteSpace(text) || added.Contains(c.Id + "/" + field) || remaining < 100) continue;
                var excerpt = ResearchRetrieval.Excerpt(text, q, Math.Min(limit, remaining)); remaining -= excerpt.Length;
                var parentId = c.ParentId;
                if (parentId != null && (!sourceRows.TryGetValue(parentId, out var contextParent) || !Related(c, contextParent)))
                { parentId = null; missingContext = true; }
                sources.Add(new("s" + sources.Count, c.Id, c.Kind == "Post" ? c.Id : c.PostId!, field, excerpt, c.Source,
                    parentId, c.Permalink, c.CreatedUtc, excerpt.Length < text.Length, assessments.GetValueOrDefault(c.Id)));
                added.Add(c.Id + "/" + field); dependencies[c.Id] = c;
            }
        }
        foreach (var post in selected) Add(post, 900);
        // Round-robin across threads so one large conversation cannot consume the entire input budget.
        var groups = anchors.GroupBy(c => c.PostId).Select(g => g.ToArray()).ToArray();
        for (var i = 0; i < groups.Select(g => g.Length).DefaultIfEmpty().Max(); i++)
            foreach (var group in groups.Where(g => g.Length > i))
            {
                var c = group[i];
                var chain = new List<Content>(); var cursor = c; var visited = new HashSet<string> { c.Id };
                while (cursor.ParentId != null && sourceRows.TryGetValue(cursor.ParentId, out var parent) && Related(cursor, parent) && visited.Add(parent.Id) && chain.Count < CommentQuality.MaxAncestors)
                { chain.Add(parent); cursor = parent; }
                // Closest parent first: very deep branches must not starve their own anchor.
                foreach (var parent in chain.Take(3)) Add(parent, anchorIds.Contains(parent.Id) ? 650 : 350);
                Add(c, 650);
            }
        sources = ResearchBranches.Annotate(sources.ToArray(), branchRows, selections).ToList();
        var packedIds = sources.Select(s => s.ContentId).ToHashSet(StringComparer.Ordinal);
        trace = trace with { Stage = "SamplePacked", AvailableComments = availableComments, PoolLimited = poolLimited,
            Comments = traceComments.Select(c => c with { Decision = packedIds.Contains(c.Id) ?
                (c.SelectionRank.HasValue ? "Packed:" + c.Decision : "Packed:AncestorContext") :
                c.SelectionRank.HasValue ? "SelectedButNotPacked" : c.Decision }).ToArray(),
            Packed = sources.Select(s => { var c = branchRows[s.ContentId]; return new TracePacked(c.Id, s.PostId,
                c.Version, ContentRevisions.Observation(c), s.Field, s.Text.Length, s.Truncated,
                c.Kind == "Post" ? "Post" : anchorIds.Contains(c.Id) ? "SelectedComment" : "AncestorContext"); }).ToArray() };
        await ResearchTrace.SaveAsync(db, run.Id, trace, ct);
        var branchCoverage = ResearchBranches.Coverage(sources.ToArray(), branchRows, poolLimited);
        await StoreDependencies(run, dependencies.Values, ct);
        var sampled = sources.Select(s => s.ContentId).Distinct().Count(id => sourceRows[id].Kind == "Comment");
        var sentimentSummary = RemediationPlaybookBuilder.Summarize(assessments.Values, totalSkippedNoise, totalBrandExcluded);
        coverage = new(count, posts.Length, selected.Length, availableComments, sampled,
            sources.Select(s => s.ContentId).Distinct().Count(), count > posts.Length || availableComments > sampled || sources.Any(s => s.Truncated),
            Retrieval: retrieved.Info, Branches: branchCoverage, Sentiment: sentimentSummary);
        var draft = await model.SynthesizeAsync(q, sources.ToArray(), observer, ct);
        ValidateDraft(draft, sources.ToArray());
        var findings = Array.Empty<ResearchFinding>(); var overview = "Chưa có phát hiện đủ bằng chứng trong phần nội dung đã đọc.";
        if (draft.Findings.Length > 0)
        {
            var review = Pipe.VerifyCitationsStrict
                ? await model.VerifyAsync(q, sources.ToArray(), draft, observer, ct)
                : new ResearchVerification(true, Enumerable.Range(0, draft.Findings.Length).ToArray());
            if (review.SupportedFindings == null || review.SupportedFindings.Any(i => i < 0 || i >= draft.Findings.Length)) throw new AnalysisException("InvalidResearchVerification");
            var sourceMap = sources.ToDictionary(s => s.Id);
            ResearchCitation Cite(ResearchQuote quote) { var s = sourceMap[quote.SourceId]; return new(s.ContentId, s.PostId, quote.Quote, s.Field, s.Source, s.Permalink, s.PublishedUtc, s.Branch); }
            findings = review.SupportedFindings.Distinct().Order().Select(i => draft.Findings[i]).Select(f => new ResearchFinding(f.Title, f.Observation,
                f.Inference, f.Hypothesis, f.ValidationStep, f.Evidence.Select(Cite).ToArray(), f.CounterEvidence.Select(Cite).ToArray(),
                f.Evidence.Select(e => sourceMap[e.SourceId].PostId.Replace("reddit-archive:", "reddit:", StringComparison.Ordinal)).Distinct().Count(),
                ResearchBranches.Basis(f, sources.ToArray()),
                RemediationPlaybookBuilder.Build(f, sources.ToArray(), Pipe))).ToArray();
            if (findings.Length > 0) overview = review.OverviewSupported && findings.Length == draft.Findings.Length ? draft.Overview :
                $"Tìm thấy {findings.Length} phát hiện có dẫn chứng trong phần hội thoại đã khảo sát. Xem từng phát hiện và các điểm cần kiểm chứng bên dưới.";
        }
        var gaps = new List<string> { "Mẫu hội thoại mạng xã hội không đại diện cho toàn bộ thị trường hoặc người dùng Việt Nam." };
        gaps.Add("Comment được chọn bằng tín hiệu giá trị, phản biện và đa dạng nhánh; điểm quy tắc chưa phải độ tin cậy đã hiệu chuẩn. Like/react không chứng minh nội dung đúng.");
        gaps.Add("Nhánh là quan hệ reply trong bài, không phải cụm chủ đề hay nguồn xác nhận độc lập. Số tài khoản và lời trùng chỉ mô tả trích dẫn, không chứng minh số người thật hoặc đồng thuận.");
        if (branchCoverage.IncompleteSampledComments > 0)
            gaps.Add($"{branchCoverage.IncompleteSampledComments} comment trong mẫu thiếu một phần ngữ cảnh cha hoặc chỉ có trích đoạn cha. Chỉ dùng phát biểu tự đủ nghĩa; không suy diễn câu trả lời ngắn.");
        if (retrieved.Info.LocalAvailable > retrieved.Info.LocalDocuments)
            gaps.Add($"Tìm ngữ nghĩa đã xét {retrieved.Info.LocalDocuments}/{retrieved.Info.LocalAvailable} nội dung hợp lệ. Phần chưa được lập chỉ mục hoặc ngoài giới hạn của chế độ dự phòng chưa được tìm bằng ngữ nghĩa cục bộ.");
        if (retrieved.Info.LocalError == "CorpusIndexPending")
            gaps.Add("Chỉ mục ngữ nghĩa đang được cập nhật ở nền; dữ liệu mới hoặc vừa sửa có thể chưa xuất hiện trong kết quả ngữ nghĩa.");
        else if (retrieved.Info.LocalError != null)
            gaps.Add("Bộ tìm ngữ nghĩa cục bộ không hoàn tất; lượt này dùng các đường truy hồi dự phòng, không coi kết quả ít là bằng chứng không có vấn đề.");
        if (poolLimited) gaps.Add("Một bài vượt cửa sổ sàng lọc nhanh 2.000 comment cộng kết quả truy hồi. Các comment ngoài cửa sổ chưa được đánh giá.");
        if (coverage.Truncated) gaps.Add("Lượt nhanh chỉ đọc một phần nội dung. Cần bổ sung các nhánh chưa đọc trước khi kết luận rộng hơn.");
        if (missingContext || sources.Any(s => s.ParentId != null && !sources.Any(p => p.ContentId == s.ParentId)))
            gaps.Add("Một số phản hồi chưa có đầy đủ nội dung cha trong mẫu; không suy trải nghiệm từ câu trả lời thiếu ngữ cảnh.");
        if (selected.Length == 1) gaps.Add("Chỉ một hội thoại được chọn; chưa xác nhận vấn đề lặp lại ở các cuộc trao đổi độc lập.");
        if (findings.Length == 0) gaps.Add("Chưa có phát hiện phù hợp vượt qua bước kiểm tra. Hãy bổ sung bài đúng đối tượng hoặc làm rõ câu hỏi.");
        return await Finish(run, plan, findings, overview, coverage, gaps.ToArray(), ct);
    }

    private async Task StoreDependencies(ResearchAnswerRun run, IEnumerable<Content> rows, CancellationToken ct)
    {
        var data = rows.ToArray();
        var hashes = data.Select(c => new ContentDependency(c.Id, c.Version, ContentRevisions.Observation(c))).ToArray();
        var expiry = data.Select(c => c.ExpiresUtc).Append(run.CreatedUtc.AddMinutes(10)).Min();
        var keys = string.Join("", data.Select(c => c.Kind == "Post" ? c.Id : c.PostId).Where(id => id != null).Distinct().Select(id => "|" + id + "|"));
        var changed = await db.ResearchAnswerRuns.Where(r => r.Id == run.Id && r.State == "Running").ExecuteUpdateAsync(p => p
            .SetProperty(r => r.DependenciesJson, JsonSerializer.Serialize(hashes, Intelligence.Json))
            .SetProperty(r => r.PostKeys, keys).SetProperty(r => r.ExpiresUtc, expiry), ct);
        if (changed == 0) throw new AnalysisException("ResearchStopped");
    }

    public async Task<bool> FreshAsync(ResearchAnswerRun run, CancellationToken ct, bool historical=false)
    {
        if (!await WorkspaceContentAccess.CurrentAsync(db, ct)) return false;
        if (run.State == "Stale" || !historical&&run.ExpiresUtc <= DateTime.UtcNow) return false;
        var scope=JsonSerializer.Deserialize<ResearchQuestion>(run.QuestionJson,Intelligence.Json);
        if(scope?.ReviewSnapshotId is {} snapshotId){
            try { var reviewed=await ReviewSnapshots.Load(db,snapshotId,ct); if(reviewed.Snapshot.Fingerprint!=run.CorpusHash)return false; }
            catch(AnalysisException){return false;}
        }
        else if(!historical&&run.CorpusHash.Length>0){
            if(scope==null||await ResearchReuse.CorpusAsync(db,scope,ct)!=run.CorpusHash)return false;
        }
        var dependencies = JsonSerializer.Deserialize<ContentDependency[]>(run.DependenciesJson, Intelligence.Json)!;
        var ids = dependencies.Select(d => d.Id).ToArray();
        var rows = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        return dependencies.All(d => rows.TryGetValue(d.Id, out var c) && Intelligence.Available(c, DateTime.UtcNow) && ContentRevisions.Observation(c) == d.Hash);
    }

    private async Task<ResearchAnswer> Finish(ResearchAnswerRun run, ResearchPlan plan, ResearchFinding[] findings, string overview,
        ResearchCoverage coverage, string[] gaps, CancellationToken ct, TopicSynthesisBasis? topicSynthesis = null)
    {
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var fresh = await db.ResearchAnswerRuns.AsNoTracking().SingleAsync(r => r.Id == run.Id, ct);
        if (fresh.State != "Running" || !await FreshAsync(fresh, ct)) throw new AnalysisException("ResearchEvidenceChanged");
        var answer = new ResearchAnswer(run.Id, findings.Length == 0 ? "insufficient" : "limited", overview, plan, findings, coverage, gaps,
            new(fresh.ProviderCalls, fresh.InputTokens, fresh.OutputTokens, fresh.UsageIncomplete, fresh.EmbeddingRequests), DateTime.UtcNow, TopicSynthesis: topicSynthesis);
        var dependencies=JsonSerializer.Deserialize<ContentDependency[]>(fresh.DependenciesJson,Intelligence.Json)!;
        var ids=dependencies.Select(d=>d.Id).ToArray();
        var expiry=await db.Contents.Where(c=>ids.Contains(c.Id)).Select(c=>(DateTime?)c.ExpiresUtc).MinAsync(ct);
        var cacheExpiry=expiry is {} end&&end<DateTime.UtcNow.Add(ResearchReuse.Lifetime)?end:DateTime.UtcNow.Add(ResearchReuse.Lifetime);
        if(plan.Scope.ReviewSnapshotId is {} snapshotId){var reviewed=await ReviewSnapshots.Load(db,snapshotId,ct);if(reviewed.Snapshot.ExpiresUtc<cacheExpiry)cacheExpiry=reviewed.Snapshot.ExpiresUtc;}
        answer=answer with{Cache=new(false,null,cacheExpiry)};
        await db.ResearchAnswerRuns.Where(r => r.Id == run.Id && r.State == "Running").ExecuteUpdateAsync(p => p
            .SetProperty(r => r.State, "Complete").SetProperty(r=>r.ExpiresUtc,cacheExpiry).SetProperty(r => r.AnswerJson, JsonSerializer.Serialize(answer, Intelligence.Json)), ct);
        // Publish and release an unused allowance atomically; a crash after commit must not charge an empty corpus.
        if (fresh.ProviderCalls == 0 && fresh.UsageId.HasValue)
            await db.BusinessUsage.Where(u => u.Id == fresh.UsageId).ExecuteUpdateAsync(p => p.SetProperty(u => u.Refunded, true), ct);
        await tx.CommitAsync(ct);
        return answer;
    }

    public static void ValidateDraft(ResearchDraft draft, ResearchSource[] sources)
    {
        if (draft.Overview == null || draft.Overview.Length > 1200 || draft.Findings == null || draft.Findings.Length > 4)
            throw new AnalysisException("InvalidResearchAnswer");
        var map = sources.ToDictionary(s => s.Id);
        foreach (var f in draft.Findings)
        {
            if (f == null || string.IsNullOrWhiteSpace(f.Title) || f.Title.Length > 160 || string.IsNullOrWhiteSpace(f.Observation) ||
                new[] { f.Observation, f.Inference, f.Hypothesis, f.ValidationStep }.Any(v => v == null || v.Length > 1000) ||
                f.Evidence == null || f.Evidence.Length is < 1 or > 4 || f.CounterEvidence == null || f.CounterEvidence.Length > 3)
                throw new AnalysisException("InvalidResearchAnswer");
            foreach (var e in f.Evidence.Concat(f.CounterEvidence))
                if (e == null || e.SourceId == null || !map.TryGetValue(e.SourceId, out var s) || string.IsNullOrWhiteSpace(e.Quote) ||
                    e.Quote.Length > 500 || !s.Text.Contains(e.Quote, StringComparison.Ordinal)) throw new AnalysisException("InvalidResearchCitation");
        }
    }
    private static string Clip(string? text, int count)
    {
        if (text == null) return "";
        var length = Math.Min(text.Length, count);
        if (length < text.Length && length > 0 && char.IsHighSurrogate(text[length - 1])) length--;
        return text[..length];
    }
}
