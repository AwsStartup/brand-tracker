using System.Collections.Concurrent;
using System.Data;
using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record CrawlApiProviderStatus(
    CrawlApiProviderSpec Spec,
    bool Enabled,
    bool Configured,
    string? KeyHint,
    int DailyLimit,
    long DailyUsed,
    int MonthlyLimit,
    long MonthlyUsed,
    long TotalBlocked,
    int WarningPercent,
    int CutoffPercent,
    string QuotaState, // Ok | Warning | Exhausted
    DateTime? LastProbeUtc,
    string? LastProbeState,
    string? LastProbeMessage,
    int Revision,
    DateTime? UpdatedUtc);

public sealed record CrawlApiUpdateInput(
    bool Enabled,
    Dictionary<string, string?>? Secrets,
    int? DailyQuotaLimit = null,
    int? MonthlyQuotaLimit = null,
    int? WarningPercent = null,
    int? CutoffPercent = null);

public sealed class CrawlApiVault(Func<ProblemDbContext> createDb, ISecretCipher cipher, TimeProvider? clock = null) : IManagedCrawlProviderSource
{
    public const string ManagedScheme = "managed://";
    private const string Purpose = "BrandTracker.CrawlApiVault.v1";
    private readonly object cacheSync = new();
    private CrawlGatewayDefinition[] cached = [];
    private DateTime cacheExpiresUtc = DateTime.MinValue;
    private DateTime Now => (clock ?? TimeProvider.System).GetUtcNow().UtcDateTime;

    public void InvalidateCache()
    {
        lock (cacheSync) cacheExpiresUtc = DateTime.MinValue;
    }

    public IReadOnlyList<CrawlGatewayDefinition> ActiveProviders()
    {
        var now = Now;
        lock (cacheSync)
        {
            if (now < cacheExpiresUtc) return cached;
        }
        try
        {
            using var db = createDb();
            var rows = db.CrawlApiProviders.AsNoTracking().Where(x => x.Enabled).ToList();
            var list = new List<CrawlGatewayDefinition>();
            foreach (var row in rows)
            {
                var spec = CrawlApiCatalog.Find(row.ProviderId);
                if (spec == null) continue;
                if (spec.RequiresKey && string.IsNullOrWhiteSpace(row.EncryptedSecretsJson)) continue;
                list.Add(new CrawlGatewayDefinition
                {
                    Id = spec.Id,
                    Endpoint = ManagedScheme + spec.Id,
                    PublicDiscovery = spec.PublicDiscovery,
                    SearchPriority = spec.SearchPriority,
                    FetchPriority = spec.FetchPriority,
                    SearchSources = spec.SearchSources,
                    FetchSources = spec.FetchSources,
                    TimeoutSeconds = 40
                });
            }
            var snapshot = list.ToArray();
            lock (cacheSync)
            {
                cached = snapshot;
                cacheExpiresUtc = now.AddSeconds(15);
            }
            return snapshot;
        }
        catch
        {
            return [];
        }
    }

    public async Task<CrawlApiProviderStatus[]> ListAsync(CancellationToken ct)
    {
        await using var db = createDb();
        var now = Now;
        var dayKey = now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var monthKey = now.ToString("yyyy-MM", CultureInfo.InvariantCulture);
        var rows = await db.CrawlApiProviders.AsNoTracking().ToDictionaryAsync(x => x.ProviderId, ct);
        var buckets = await db.CrawlApiQuotaBuckets.AsNoTracking()
            .Where(b => b.PeriodKind == "Day" && b.PeriodKey == dayKey || b.PeriodKind == "Month" && b.PeriodKey == monthKey)
            .ToListAsync(ct);

        return CrawlApiCatalog.All.Select(spec =>
        {
            rows.TryGetValue(spec.Id, out var row);
            var dailyLimit = row?.DailyQuotaLimit > 0 ? row.DailyQuotaLimit : spec.DefaultDailyLimit;
            var monthlyLimit = row?.MonthlyQuotaLimit > 0 ? row.MonthlyQuotaLimit : spec.DefaultMonthlyLimit;
            var warn = row?.WarningPercent is >= 50 and <= 99 ? row.WarningPercent : 80;
            var cutoff = row?.CutoffPercent is >= 55 and <= 100 ? row.CutoffPercent : 95;
            var dayBucket = buckets.FirstOrDefault(b => b.ProviderId == spec.Id && b.PeriodKind == "Day");
            var monthBucket = buckets.FirstOrDefault(b => b.ProviderId == spec.Id && b.PeriodKind == "Month");
            var dailyUsed = dayBucket?.UnitsUsed ?? 0;
            var monthlyUsed = monthBucket?.UnitsUsed ?? 0;
            // Each denial is already counted in the UTC month, including today's denials.
            var blocked = monthBucket?.BlockedCalls ?? 0;
            var configured = !spec.RequiresKey || !string.IsNullOrWhiteSpace(row?.EncryptedSecretsJson);
            var dailyCutoff = Math.Max(1L, (long)dailyLimit * cutoff / 100);
            var monthlyCutoff = Math.Max(1L, (long)monthlyLimit * cutoff / 100);
            var dailyWarn = Math.Max(1L, (long)dailyLimit * warn / 100);
            var monthlyWarn = Math.Max(1L, (long)monthlyLimit * warn / 100);
            var quotaState = dailyUsed >= dailyCutoff || monthlyUsed >= monthlyCutoff ? "Exhausted"
                : dailyUsed >= dailyWarn || monthlyUsed >= monthlyWarn ? "Warning" : "Ok";

            return new CrawlApiProviderStatus(
                spec,
                row?.Enabled ?? false,
                configured,
                row?.KeyHint,
                dailyLimit,
                dailyUsed,
                monthlyLimit,
                monthlyUsed,
                blocked,
                warn,
                cutoff,
                quotaState,
                row?.LastProbeUtc,
                row?.LastProbeState,
                row?.LastProbeMessage,
                row?.Revision ?? 0,
                row?.UpdatedUtc);
        }).ToArray();
    }

    public async Task<CrawlApiProviderStatus> UpsertAsync(Guid actor, string providerId, CrawlApiUpdateInput input, CancellationToken ct)
    {
        var spec = CrawlApiCatalog.Find(providerId) ?? throw new ArgumentException("Provider API không tồn tại trong danh mục.");
        var warn = input.WarningPercent ?? 80;
        var cutoff = input.CutoffPercent ?? 95;
        if (warn is < 50 or > 99 || cutoff is < 55 or > 100 || warn >= cutoff)
            throw new ArgumentException("Ngưỡng cảnh báo (50–99%) phải nhỏ hơn ngưỡng tự ngắt bảo vệ (55–100%).");

        await using var db = createDb();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var row = await db.CrawlApiProviders.SingleOrDefaultAsync(x => x.ProviderId == spec.Id, ct);
        if (row == null)
        {
            row = new CrawlApiProviderRow
            {
                ProviderId = spec.Id,
                DailyQuotaLimit = spec.DefaultDailyLimit,
                MonthlyQuotaLimit = spec.DefaultMonthlyLimit
            };
            db.CrawlApiProviders.Add(row);
        }

        var existingSecrets = ReadSecretsInternal(row.EncryptedSecretsJson);
        if (input.Secrets != null)
        {
            foreach (var (k, v) in input.Secrets)
            {
                if (!spec.SecretFields.Contains(k, StringComparer.Ordinal))
                    throw new ArgumentException("Trường cấu hình không hợp lệ: " + k);
                if (v == null) continue; // null keeps existing value; empty string clears optional field
                var trimmed = v.Trim();
                if (trimmed.Length > 2048 || trimmed.Any(char.IsControl))
                    throw new ArgumentException("Giá trị khóa cấu hình chứa ký tự không hợp lệ.");
                if (trimmed.Length == 0) existingSecrets.Remove(k);
                else existingSecrets[k] = trimmed;
            }
        }

        if (spec.RequiresKey)
        {
            var required = spec.Id == "reddit-oauth" ? new[] { "clientId", "clientSecret", "userAgent" } : ["apiKey"];
            var hasRequired = required.All(r => existingSecrets.TryGetValue(r, out var val) && !string.IsNullOrWhiteSpace(val));
            if (input.Enabled && !hasRequired)
                throw new ArgumentException($"Cần nhập đầy đủ khóa bắt buộc ({string.Join(", ", required)}) trước khi bật {spec.Name}.");
            row.EncryptedSecretsJson = existingSecrets.Count == 0 ? null : cipher.Protect(Purpose, JsonSerializer.Serialize(existingSecrets, Intelligence.Json));
            var primarySecret = existingSecrets.GetValueOrDefault(required[0]);
            row.KeyHint = MaskSecret(primarySecret);
        }
        else
        {
            row.KeyHint = "Public Free API";
        }

        if (input.DailyQuotaLimit is { } dl)
        {
            if (dl is < 1 or > 10_000_000) throw new ArgumentException("Hạn mức ngày phải từ 1 đến 10.000.000.");
            row.DailyQuotaLimit = dl;
        }
        if (input.MonthlyQuotaLimit is { } ml)
        {
            if (ml is < 1 or > 100_000_000 || ml < row.DailyQuotaLimit) throw new ArgumentException("Hạn mức tháng phải lớn hơn hoặc bằng hạn mức ngày.");
            row.MonthlyQuotaLimit = ml;
        }
        row.WarningPercent = warn;
        row.CutoffPercent = cutoff;
        row.Enabled = input.Enabled;
        row.Revision++;
        row.UpdatedBy = actor;
        row.UpdatedUtc = Now;

        db.BusinessAudit.Add(new BusinessAudit
        {
            ActorId = actor,
            Action = "CrawlApiConfigured",
            Target = spec.Id,
            Note = $"enabled={row.Enabled}; daily={row.DailyQuotaLimit}; monthly={row.MonthlyQuotaLimit}; cutoff={row.CutoffPercent}%"
        });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        InvalidateCache();
        return (await ListAsync(ct)).Single(x => x.Spec.Id == spec.Id);
    }

    public async Task ClearSecretsAsync(Guid actor, string providerId, CancellationToken ct)
    {
        var spec = CrawlApiCatalog.Find(providerId) ?? throw new ArgumentException("Provider không hợp lệ.");
        await using var db = createDb();
        var row = await db.CrawlApiProviders.SingleOrDefaultAsync(x => x.ProviderId == spec.Id, ct);
        if (row != null)
        {
            row.Enabled = false;
            row.EncryptedSecretsJson = null;
            row.KeyHint = null;
            row.Revision++;
            row.UpdatedBy = actor;
            row.UpdatedUtc = Now;
            db.BusinessAudit.Add(new BusinessAudit { ActorId = actor, Action = "CrawlApiSecretsCleared", Target = spec.Id, Note = "Disabled and secrets purged" });
            await db.SaveChangesAsync(ct);
            InvalidateCache();
        }
    }

    public async Task<(Dictionary<string, string> Secrets, CrawlApiProviderRow Row)> LoadReadyAsync(string providerId, CancellationToken ct)
    {
        var spec = CrawlApiCatalog.Find(providerId) ?? throw new SourceException("GatewayNotInstalled");
        await using var db = createDb();
        var row = await db.CrawlApiProviders.AsNoTracking().SingleOrDefaultAsync(x => x.ProviderId == providerId, ct);
        if (row == null || !row.Enabled) throw new SourceException("GatewayNotInstalled");
        var secrets = ReadSecretsInternal(row.EncryptedSecretsJson);
        if (spec.RequiresKey && secrets.Count == 0) throw new SourceException("GatewayNotInstalled");
        return (secrets, row);
    }

    public async Task ReserveQuotaAsync(string providerId, int units, CancellationToken ct)
    {
        if (units <= 0) return;
        var spec = CrawlApiCatalog.Find(providerId) ?? throw new SourceException("GatewayNotInstalled");
        var now = Now;
        var dayKey = now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var monthKey = now.ToString("yyyy-MM", CultureInfo.InvariantCulture);

        await using var db = createDb();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        var lockName = "crawl-api-quota:" + providerId;
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"DECLARE @r int; EXEC @r=sp_getapplock @Resource={lockName},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=5000; IF @r<0 THROW 51003,'Quota lock busy',1;", ct);

        var row = await db.CrawlApiProviders.AsNoTracking().SingleOrDefaultAsync(x => x.ProviderId == providerId, ct);
        var dailyLimit = row?.DailyQuotaLimit > 0 ? row.DailyQuotaLimit : spec.DefaultDailyLimit;
        var monthlyLimit = row?.MonthlyQuotaLimit > 0 ? row.MonthlyQuotaLimit : spec.DefaultMonthlyLimit;
        var cutoff = row?.CutoffPercent is >= 55 and <= 100 ? row.CutoffPercent : 95;
        var maxDaily = Math.Max(1L, (long)dailyLimit * cutoff / 100);
        var maxMonthly = Math.Max(1L, (long)monthlyLimit * cutoff / 100);

        var day = await db.CrawlApiQuotaBuckets.SingleOrDefaultAsync(x => x.ProviderId == providerId && x.PeriodKind == "Day" && x.PeriodKey == dayKey, ct);
        if (day == null) { day = new CrawlApiQuotaBucket { ProviderId = providerId, PeriodKind = "Day", PeriodKey = dayKey }; db.CrawlApiQuotaBuckets.Add(day); }
        var month = await db.CrawlApiQuotaBuckets.SingleOrDefaultAsync(x => x.ProviderId == providerId && x.PeriodKind == "Month" && x.PeriodKey == monthKey, ct);
        if (month == null) { month = new CrawlApiQuotaBucket { ProviderId = providerId, PeriodKind = "Month", PeriodKey = monthKey }; db.CrawlApiQuotaBuckets.Add(month); }

        var monthExceeded = month.UnitsUsed + units > maxMonthly;
        if (day.UnitsUsed + units > maxDaily || monthExceeded)
        {
            day.BlockedCalls++;
            month.BlockedCalls++;
            day.UpdatedUtc = month.UpdatedUtc = now;
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            var reset = monthExceeded ? now.Date.AddDays(1 - now.Day).AddMonths(1) : now.Date.AddDays(1);
            throw new SourceException("GatewayQuotaExhausted") { RetryAfterUtc = reset };
        }

        day.UnitsUsed += units;
        day.CallsCount++;
        day.UpdatedUtc = now;
        month.UnitsUsed += units;
        month.CallsCount++;
        month.UpdatedUtc = now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }

    public async Task RecordProbeAsync(string providerId, string state, string message, CancellationToken ct)
    {
        await using var db = createDb();
        var row = await db.CrawlApiProviders.SingleOrDefaultAsync(x => x.ProviderId == providerId, ct);
        if (row == null)
        {
            var spec = CrawlApiCatalog.Find(providerId) ?? throw new ArgumentException("Unknown provider.");
            row = new CrawlApiProviderRow { ProviderId = providerId, DailyQuotaLimit = spec.DefaultDailyLimit, MonthlyQuotaLimit = spec.DefaultMonthlyLimit };
            db.CrawlApiProviders.Add(row);
        }
        row.LastProbeUtc = Now;
        row.LastProbeState = state;
        row.LastProbeMessage = message.Length > 500 ? message[..500] : message;
        await db.SaveChangesAsync(ct);
    }

    private Dictionary<string, string> ReadSecretsInternal(string? encrypted)
    {
        if (string.IsNullOrWhiteSpace(encrypted)) return new(StringComparer.Ordinal);
        try
        {
            var json = cipher.Unprotect(Purpose, encrypted);
            return JsonSerializer.Deserialize<Dictionary<string, string>>(json, Intelligence.Json) ?? new(StringComparer.Ordinal);
        }
        catch (CryptographicException)
        {
            return new(StringComparer.Ordinal);
        }
    }

    private static string? MaskSecret(string? secret)
    {
        if (string.IsNullOrWhiteSpace(secret)) return null;
        if (secret.Length <= 8) return new string('•', secret.Length);
        return $"{secret[..4]}••••{secret[^4..]}";
    }
}

public sealed class ManagedApiGatewayTransport(ICrawlGatewayTransport inner, CrawlApiVault vault, HttpClient? customHttp = null) : ICrawlGatewayTransport, IDisposable
{
    private readonly HttpClient http = customHttp ?? new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false, AutomaticDecompression = DecompressionMethods.All })
    {
        Timeout = TimeSpan.FromSeconds(35),
        MaxResponseContentBufferSize = 6_000_000
    };
    private readonly ConcurrentDictionary<string, (string Token, DateTime ExpiresUtc)> redditTokens = new();

    public async Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct)
    {
        if (provider.Endpoint == null || !provider.Endpoint.StartsWith(CrawlApiVault.ManagedScheme, StringComparison.Ordinal))
            return await inner.SendAsync(provider, request, ct);

        var id = provider.Endpoint[CrawlApiVault.ManagedScheme.Length..];
        var (secrets, _) = await vault.LoadReadyAsync(id, ct);

        return id switch
        {
            "youtube-data-api" => await ExecuteYouTubeDataApiAsync(secrets, request, ct),
            "serper-search" => await ExecuteSerperSearchAsync(secrets, request, ct),
            "tavily-search" => await ExecuteTavilySearchAsync(secrets, request, ct),
            "brave-search" => await ExecuteBraveSearchAsync(secrets, request, ct),
            "exa-search" => await ExecuteExaSearchAsync(secrets, request, ct),
            "hn-algolia" => await ExecuteHnAlgoliaAsync(request, ct),
            "reddit-oauth" => await ExecuteRedditOAuthAsync(secrets, request, ct),
            "apify-social" => await ExecuteApifySocialAsync(secrets, request, ct),
            "scrapecreators-social" => await ExecuteScrapeCreatorsAsync(secrets, request, ct),
            "ensembledata-social" => await ExecuteEnsembleDataAsync(secrets, request, ct),
            _ => throw new SourceException("GatewayNotInstalled")
        };
    }

    // 1. YouTube Data API v3 (Official Free Tier: 10,000 units/day)
    private async Task<CrawlGatewayResponse> ExecuteYouTubeDataApiAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        if (req.Source != "youtube") return Error(req, "GatewayUnsupportedScope", 0);

        if (req.Operation == "search")
        {
            if (req.StatisticsVideoIds is {} statisticsIds)
            {
                if (statisticsIds.Length is < 1 or > 20 || statisticsIds.Any(id => id == null || !Regex.IsMatch(id, "^[A-Za-z0-9_-]{11}$")))
                    return Error(req, "GatewayInvalidPayload", 0);
                await vault.ReserveQuotaAsync("youtube-data-api", 1, ct);
                using var statsDoc = await SendGoogleJsonAsync("https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=" +
                    Uri.EscapeDataString(string.Join(',', statisticsIds)), apiKey, ct);
                var statsHits = new List<NativeSearchHit>();
                if (statsDoc.RootElement.TryGetProperty("items", out var statItems) && statItems.ValueKind == JsonValueKind.Array)
                {
                    var requested = statisticsIds.ToHashSet(StringComparer.Ordinal);
                    foreach (var item in statItems.EnumerateArray())
                    {
                        var video = JStr(item, "id");
                        if (video == null || !requested.Remove(video)) continue;
                        item.TryGetProperty("statistics", out var stats);
                        item.TryGetProperty("snippet", out var snippet);
                        var views = long.TryParse(JStr(stats, "viewCount"), NumberStyles.None, CultureInfo.InvariantCulture, out var count) ? (long?)count : null;
                        statsHits.Add(new("https://www.youtube.com/watch?v=" + video, statsHits.Count + 1,
                            ReportedComments: JInt(stats, "commentCount"), PublishedUtc: JDate(snippet, "publishedAt")) { ViewCount = views });
                    }
                }
                return new(1, "youtube", "search", Search: new(statsHits.Select(h => h.Url).ToArray(),
                    Hits: statsHits.ToArray(), Ranking: "gateway-discovery"), Complete: true, Usage: Meter(1, req));
            }
            await vault.ReserveQuotaAsync("youtube-data-api", 100, ct);
            var order = req.Sort == "popular" ? "viewCount" : req.Sort == "recent" ? "date" : "relevance";
            var url = new StringBuilder("https://www.googleapis.com/youtube/v3/search?part=snippet&type=video")
                .Append("&maxResults=").Append(Math.Clamp(req.Limit, 1, 20))
                .Append("&order=").Append(order)
                .Append("&q=").Append(Uri.EscapeDataString(req.Query ?? ""));
            if (PublishedAfter(req.TimeRange) is { } after)
                url.Append("&publishedAfter=").Append(Uri.EscapeDataString(after.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture)));

            using var doc = await SendGoogleJsonAsync(url.ToString(), apiKey, ct);
            var urls = new List<string>();
            var hits = new List<NativeSearchHit>();
            if (doc.RootElement.TryGetProperty("items", out var items) && items.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in items.EnumerateArray())
                {
                    var vid = item.TryGetProperty("id", out var idObj) && idObj.TryGetProperty("videoId", out var v) ? v.GetString() : null;
                    if (string.IsNullOrWhiteSpace(vid) || !Regex.IsMatch(vid, "^[A-Za-z0-9_-]{11}$")) continue;
                    var watchUrl = "https://www.youtube.com/watch?v=" + vid;
                    if (urls.Contains(watchUrl)) continue;
                    urls.Add(watchUrl);
                    item.TryGetProperty("snippet", out var snip);
                    DateTime? pub = snip.ValueKind == JsonValueKind.Object && snip.TryGetProperty("publishedAt", out var p) && DateTimeOffset.TryParse(p.GetString(), out var dto) ? dto.UtcDateTime : null;
                    hits.Add(new NativeSearchHit(watchUrl, urls.Count, Clip( JStr(snip, "title"), 500), Clip(JStr(snip, "description"), 1000), Clip(JStr(snip, "channelTitle"), 128), PublishedUtc: pub));
                    if (urls.Count >= req.Limit) break;
                }
            }
            return new CrawlGatewayResponse(1, "youtube", "search",
                Search: new SocialSearchResult(urls.ToArray(), urls.Count == 0 ? null : "GatewayDiscoveryOnly", hits.ToArray(), req.Query, Ranking: "gateway-discovery", TimeRange: req.TimeRange),
                Complete: true, Usage: Meter(1, req));
        }

        // Older jobs store the upstream commentThreads page token directly.
        var videoId = req.PostId ?? throw new SourceException("GatewayInvalidPayload");
        var checkpoint = ReadYouTubeCursor(req.Cursor);
        if (checkpoint.Parents.Length > 0)
            return await FetchYouTubeRepliesAsync(videoId, apiKey, checkpoint, req, ct);
        var contents = new List<Content>();
        var httpCalls = 0;

        if (req.Cursor == null)
        {
            await vault.ReserveQuotaAsync("youtube-data-api", 1, ct);
            httpCalls++;
            using var vDoc = await SendGoogleJsonAsync($"https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id={Uri.EscapeDataString(videoId)}", apiKey, ct);
            if (!vDoc.RootElement.TryGetProperty("items", out var vItems) || vItems.ValueKind != JsonValueKind.Array || vItems.GetArrayLength() == 0)
                return Error(req, "NOT_FOUND", httpCalls);
            var v = vItems[0];
            v.TryGetProperty("snippet", out var snip);
            v.TryGetProperty("statistics", out var stats);
            var postKey = "youtube:v_" + videoId;
            contents.Add(new Content
            {
                Id = postKey,
                Source = "youtube",
                ExternalId = "v_" + videoId,
                PostId = postKey,
                Kind = "Post",
                Title = Clip(JStr(snip, "title"), 1000),
                Body = Clip(JStr(snip, "description"), 200000),
                Author = Clip(JStr(snip, "channelId"), 128),
                Community = Clip(JStr(snip, "channelTitle"), 128),
                Score = JInt(stats, "likeCount"),
                ReportedComments = JInt(stats, "commentCount"),
                CreatedUtc = JDate(snip, "publishedAt"),
                Permalink = "https://www.youtube.com/watch?v=" + videoId
            });
        }

        if (httpCalls >= req.MaxRequests)
            return new CrawlGatewayResponse(1, "youtube", "fetch",
                Page: new SourcePage(contents, checkpoint.Encode()), Complete: false, Usage: Meter(httpCalls, req));

        await vault.ReserveQuotaAsync("youtube-data-api", 1, ct);
        httpCalls++;
        var cUrl = new StringBuilder("https://www.googleapis.com/youtube/v3/commentThreads?part=snippet,replies&maxResults=50&order=time&textFormat=plainText&videoId=")
            .Append(Uri.EscapeDataString(videoId));
        if (checkpoint.ThreadsToken != null) cUrl.Append("&pageToken=").Append(Uri.EscapeDataString(checkpoint.ThreadsToken));

        using var cReq = new HttpRequestMessage(HttpMethod.Get, cUrl.ToString());
        cReq.Headers.Add("X-Goog-Api-Key", apiKey);
        using var cResp = await http.SendAsync(cReq, ct);
        if (cResp.StatusCode == HttpStatusCode.Forbidden)
        {
            var errText = await cResp.Content.ReadAsStringAsync(ct);
            if (errText.Contains("commentsDisabled", StringComparison.OrdinalIgnoreCase))
                return new CrawlGatewayResponse(1, "youtube", "fetch", Page: new SourcePage(contents, null, "YouTubeCommentsUnavailable"), Complete: false, Usage: Meter(httpCalls, req));
            if (errText.Contains("quotaExceeded", StringComparison.OrdinalIgnoreCase) || errText.Contains("dailyLimitExceeded", StringComparison.OrdinalIgnoreCase))
                return Error(req, "QUOTA_EXHAUSTED", httpCalls);
            return Error(req, "SourceAccessDenied", httpCalls);
        }
        EnsureUpstreamSuccess(cResp);
        using var cDoc = JsonDocument.Parse(await cResp.Content.ReadAsStringAsync(ct));
        var seen = new HashSet<string>(contents.Select(x => x.Id), StringComparer.Ordinal);
        var incompleteParents = new List<string>();

        if (cDoc.RootElement.TryGetProperty("items", out var threads) && threads.ValueKind == JsonValueKind.Array)
        {
            foreach (var thread in threads.EnumerateArray())
            {
                if (!thread.TryGetProperty("snippet", out var ts) || !ts.TryGetProperty("topLevelComment", out var top)) continue;
                var topId = CleanToken(JStr(top, "id"));
                if (topId == null || !top.TryGetProperty("snippet", out var topSnip)) continue;
                var topComment = YouTubeComment(videoId, topId, "youtube:v_" + videoId, topSnip);
                if (seen.Add(topComment.Id)) contents.Add(topComment);
                var includedReplies = 0;
                if (thread.TryGetProperty("replies", out var repliesObj) && repliesObj.TryGetProperty("comments", out var replies) && replies.ValueKind == JsonValueKind.Array)
                {
                    foreach (var rep in replies.EnumerateArray())
                    {
                        var repId = CleanToken(JStr(rep, "id"));
                        if (repId == null || !rep.TryGetProperty("snippet", out var repSnip)) continue;
                        var reply = YouTubeComment(videoId, repId, topComment.Id, repSnip);
                        if (seen.Add(reply.Id))
                        {
                            contents.Add(reply);
                            includedReplies++;
                        }
                    }
                }
                if (JInt(ts, "totalReplyCount") > includedReplies && !incompleteParents.Contains(topId))
                    incompleteParents.Add(topId);
            }
        }

        var nextCursor = JStr(cDoc.RootElement, "nextPageToken");
        if (nextCursor != null && nextCursor == checkpoint.ThreadsToken)
            return Error(req, "InvalidSourceCursor", httpCalls);
        if (incompleteParents.Count > 0)
            nextCursor = new YouTubeCursor(nextCursor, incompleteParents.ToArray(), null).Encode();
        return new CrawlGatewayResponse(1, "youtube", "fetch",
            Page: new SourcePage(contents, nextCursor),
            Complete: nextCursor == null,
            Usage: Meter(httpCalls, req));
    }

    private sealed record YouTubeCursor(string? ThreadsToken, string[] Parents, string? ReplyToken)
    {
        public const string Prefix = "bt-yt-replies-v1:";
        public string Encode() => Prefix + JsonSerializer.Serialize(this);
    }

    private static YouTubeCursor ReadYouTubeCursor(string? raw)
    {
        if (raw == null || !raw.StartsWith(YouTubeCursor.Prefix, StringComparison.Ordinal))
            return new(raw, [], null);
        try
        {
            var cursor = JsonSerializer.Deserialize<YouTubeCursor>(raw[YouTubeCursor.Prefix.Length..]);
            if (cursor?.Parents is { Length: <= 50 } && cursor.Parents.All(p => p != null && CleanToken(p) == p)
                && (cursor.Parents.Length > 0 || cursor.ReplyToken == null))
                return cursor;
        }
        catch (JsonException) { }
        throw new SourceException("InvalidSourceCursor");
    }

    private async Task<CrawlGatewayResponse> FetchYouTubeRepliesAsync(string videoId, string apiKey,
        YouTubeCursor cursor, CrawlGatewayRequest request, CancellationToken ct)
    {
        var parent = cursor.Parents[0];
        var url = "https://www.googleapis.com/youtube/v3/comments?part=snippet&maxResults=100&textFormat=plainText&parentId=" + Uri.EscapeDataString(parent);
        if (cursor.ReplyToken != null) url += "&pageToken=" + Uri.EscapeDataString(cursor.ReplyToken);
        await vault.ReserveQuotaAsync("youtube-data-api", 1, ct);
        using var doc = await SendGoogleJsonAsync(url, apiKey, ct);
        if (!doc.RootElement.TryGetProperty("items", out var items) || items.ValueKind != JsonValueKind.Array)
            return Error(request, "GatewayInvalidPayload", 1);
        var contents = new List<Content>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in items.EnumerateArray())
        {
            var id = CleanToken(JStr(item, "id"));
            if (id == null || !item.TryGetProperty("snippet", out var snippet) || JStr(snippet, "parentId") != parent)
                return Error(request, "GatewayInvalidPayload", 1);
            if (seen.Add(id)) contents.Add(YouTubeComment(videoId, id, "youtube:c_" + parent, snippet));
        }
        var token = JStr(doc.RootElement, "nextPageToken");
        if (token != null && token == cursor.ReplyToken) return Error(request, "InvalidSourceCursor", 1);
        var remaining = token == null ? cursor.Parents[1..] : cursor.Parents;
        var next = remaining.Length == 0 ? cursor.ThreadsToken : new YouTubeCursor(cursor.ThreadsToken, remaining, token).Encode();
        return new(1, "youtube", "fetch", Page: new SourcePage(contents, next), Complete: next == null, Usage: Meter(1, request));
    }

    private static Content YouTubeComment(string videoId, string id, string parent, JsonElement snippet) => new()
    {
        Id = "youtube:c_" + id, Source = "youtube", ExternalId = "c_" + id, PostId = "youtube:v_" + videoId,
        ParentId = parent, Kind = "Comment", Body = Clip(JStr(snippet, "textDisplay") ?? JStr(snippet, "textOriginal"), 200000),
        Author = Clip(JStr(snippet, "authorDisplayName"), 128), Score = JInt(snippet, "likeCount"),
        CreatedUtc = JDate(snippet, "publishedAt"), Permalink = $"https://www.youtube.com/watch?v={videoId}&lc={id}"
    };

    // 2. Serper.dev Google SERP Discovery (Free Trial: 2,500 queries)
    private async Task<CrawlGatewayResponse> ExecuteSerperSearchAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Operation != "search") return Error(req, "GatewayUnsupportedScope", 0);
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        await vault.ReserveQuotaAsync("serper-search", 1, ct);

        var payload = new Dictionary<string, object?>
        {
            ["q"] = BuildSiteSearchQuery(req.Source, req.Query ?? ""),
            ["num"] = Math.Clamp(req.Limit * 2, 10, 20),
            ["gl"] = "vn",
            ["hl"] = "vi"
        };
        if (SerperTbs(req.TimeRange) is { } tbs) payload["tbs"] = tbs;

        using var msg = new HttpRequestMessage(HttpMethod.Post, "https://google.serper.dev/search")
        {
            Content = JsonContent.Create(payload)
        };
        msg.Headers.Add("X-API-KEY", apiKey);
        using var resp = await http.SendAsync(msg, ct);
        if (resp.StatusCode is HttpStatusCode.PaymentRequired or HttpStatusCode.Forbidden) return Error(req, "QUOTA_EXHAUSTED", 1);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        return ParseDiscoveryResults(req, doc.RootElement, "organic", "link", "title", "snippet");
    }

    // 3. Tavily Search API (Official Free Tier: 1,000 req/month)
    private async Task<CrawlGatewayResponse> ExecuteTavilySearchAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Operation != "search") return Error(req, "GatewayUnsupportedScope", 0);
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        await vault.ReserveQuotaAsync("tavily-search", 1, ct);

        var body = new
        {
            query = BuildSiteSearchQuery(req.Source, req.Query ?? ""),
            search_depth = "basic",
            max_results = Math.Clamp(req.Limit * 2, 5, 20),
            include_domains = PlatformDomains(req.Source)
        };
        using var msg = new HttpRequestMessage(HttpMethod.Post, "https://api.tavily.com/search")
        {
            Content = JsonContent.Create(body)
        };
        msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
        using var resp = await http.SendAsync(msg, ct);
        if ((int)resp.StatusCode is 402 or 432 or 433) return Error(req, "QUOTA_EXHAUSTED", 1);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        return ParseDiscoveryResults(req, doc.RootElement, "results", "url", "title", "content");
    }

    // 4. Brave Search API (Free Plan / Trial)
    private async Task<CrawlGatewayResponse> ExecuteBraveSearchAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Operation != "search") return Error(req, "GatewayUnsupportedScope", 0);
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        await vault.ReserveQuotaAsync("brave-search", 1, ct);

        var url = new StringBuilder("https://api.search.brave.com/res/v1/web/search?count=20&q=")
            .Append(Uri.EscapeDataString(BuildSiteSearchQuery(req.Source, req.Query ?? "")));
        if (BraveFreshness(req.TimeRange) is { } f) url.Append("&freshness=").Append(f);

        using var msg = new HttpRequestMessage(HttpMethod.Get, url.ToString());
        msg.Headers.Add("Accept", "application/json");
        msg.Headers.Add("X-Subscription-Token", apiKey);
        using var resp = await http.SendAsync(msg, ct);
        if (resp.StatusCode == HttpStatusCode.PaymentRequired) return Error(req, "QUOTA_EXHAUSTED", 1);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        var root = doc.RootElement.TryGetProperty("web", out var web) ? web : doc.RootElement;
        return ParseDiscoveryResults(req, root, "results", "url", "title", "description");
    }

    // 5. Exa.ai Search API (Free Trial Credits)
    private async Task<CrawlGatewayResponse> ExecuteExaSearchAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Operation != "search") return Error(req, "GatewayUnsupportedScope", 0);
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        await vault.ReserveQuotaAsync("exa-search", 1, ct);

        var body = new
        {
            query = req.Query ?? "",
            type = "auto",
            numResults = Math.Clamp(req.Limit * 2, 5, 20),
            includeDomains = PlatformDomains(req.Source)
        };
        using var msg = new HttpRequestMessage(HttpMethod.Post, "https://api.exa.ai/search")
        {
            Content = JsonContent.Create(body)
        };
        msg.Headers.Add("x-api-key", apiKey);
        using var resp = await http.SendAsync(msg, ct);
        if (resp.StatusCode == HttpStatusCode.PaymentRequired) return Error(req, "QUOTA_EXHAUSTED", 1);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        return ParseDiscoveryResults(req, doc.RootElement, "results", "url", "title", "text");
    }

    // 6. Hacker News Official Algolia Search API (100% Free, Keyless)
    private async Task<CrawlGatewayResponse> ExecuteHnAlgoliaAsync(CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Source != "hackernews" || req.Operation != "search") return Error(req, "GatewayUnsupportedScope", 0);
        await vault.ReserveQuotaAsync("hn-algolia", 1, ct);

        var endpoint = req.Sort == "recent" ? "search_by_date" : "search";
        var url = new StringBuilder($"https://hn.algolia.com/api/v1/{endpoint}?tags=story&hitsPerPage=")
            .Append(Math.Clamp(req.Limit, 1, 20))
            .Append("&query=").Append(Uri.EscapeDataString(req.Query ?? ""));
        if (PublishedAfter(req.TimeRange) is { } after)
            url.Append("&numericFilters=created_at_i>").Append(new DateTimeOffset(after).ToUnixTimeSeconds());

        using var resp = await http.GetAsync(url.ToString(), ct);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        var urls = new List<string>();
        var hits = new List<NativeSearchHit>();
        if (doc.RootElement.TryGetProperty("hits", out var arr) && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var h in arr.EnumerateArray())
            {
                var id = JStr(h, "objectID");
                if (id == null || !Regex.IsMatch(id, "^[1-9][0-9]{0,17}$")) continue;
                var itemUrl = "https://news.ycombinator.com/item?id=" + id;
                if (urls.Contains(itemUrl)) continue;
                urls.Add(itemUrl);
                hits.Add(new NativeSearchHit(itemUrl, urls.Count, Clip(JStr(h, "title"), 500), Clip(JStr(h, "story_text"), 1000),
                    "hackernews", JInt(h, "points"), JInt(h, "num_comments"), JDate(h, "created_at")));
                if (urls.Count >= req.Limit) break;
            }
        }
        return new CrawlGatewayResponse(1, "hackernews", "search",
            Search: new SocialSearchResult(urls.ToArray(), urls.Count == 0 ? null : "GatewayDiscoveryOnly", hits.ToArray(), req.Query, Ranking: "gateway-discovery", TimeRange: req.TimeRange),
            Complete: true, Usage: Meter(1, req));
    }

    // 7. Reddit Official Data API (OAuth2 Free Tier: 100 QPM)
    private async Task<CrawlGatewayResponse> ExecuteRedditOAuthAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Source != "reddit") return Error(req, "GatewayUnsupportedScope", 0);
        var clientId = secrets.GetValueOrDefault("clientId");
        var clientSecret = secrets.GetValueOrDefault("clientSecret");
        var userAgent = secrets.GetValueOrDefault("userAgent") ?? "BrandTracker/1.0 (commercial issue tracker)";
        var refresh = secrets.GetValueOrDefault("refreshToken");
        if (string.IsNullOrWhiteSpace(clientId) || string.IsNullOrWhiteSpace(clientSecret))
            throw new SourceException("GatewayNotInstalled");

        var (token, authCalls) = await GetRedditBearerAsync(clientId, clientSecret, refresh, userAgent, ct);
        if (authCalls >= req.MaxRequests) return Error(req, "REQUEST_BUDGET", authCalls);
        await vault.ReserveQuotaAsync("reddit-oauth", 1, ct);

        if (req.Operation == "search")
        {
            var sort = req.Sort == "recent" ? "new" : req.Sort;
            var sUrl = $"https://oauth.reddit.com/search?q={Uri.EscapeDataString(req.Query ?? "")}&type=link&sort={Uri.EscapeDataString(sort)}&t={Uri.EscapeDataString(req.TimeRange)}&limit={Math.Clamp(req.Limit, 1, 20)}&raw_json=1";
            using var msg = new HttpRequestMessage(HttpMethod.Get, sUrl);
            msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            msg.Headers.UserAgent.ParseAdd(userAgent);
            using var resp = await http.SendAsync(msg, ct);
            EnsureUpstreamSuccess(resp);
            using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
            var urls = new List<string>();
            var hits = new List<NativeSearchHit>();
            if (doc.RootElement.TryGetProperty("data", out var data) && data.TryGetProperty("children", out var children) && children.ValueKind == JsonValueKind.Array)
            {
                foreach (var child in children.EnumerateArray())
                {
                    if (JStr(child, "kind") != "t3" || !child.TryGetProperty("data", out var item)) continue;
                    var pid = JStr(item, "id");
                    if (pid == null || !Regex.IsMatch(pid, "^[a-z0-9]{1,32}$")) continue;
                    var postUrl = $"https://www.reddit.com/comments/{pid}/";
                    if (urls.Contains(postUrl)) continue;
                    urls.Add(postUrl);
                    DateTime? pub = item.TryGetProperty("created_utc", out var ts) && ts.TryGetDouble(out var sec) && sec > 0 ? DateTime.UnixEpoch.AddSeconds(sec) : null;
                    hits.Add(new NativeSearchHit(postUrl, urls.Count, Clip(JStr(item, "title"), 500), Clip(JStr(item, "selftext"), 1000),
                        Clip(JStr(item, "subreddit"), 100), JInt(item, "score"), JInt(item, "num_comments"), pub));
                    if (urls.Count >= req.Limit) break;
                }
            }
            return new CrawlGatewayResponse(1, "reddit", "search",
                Search: new SocialSearchResult(urls.ToArray(), null, hits.ToArray(), req.Query, Ranking: "gateway-discovery", TimeRange: req.TimeRange),
                Complete: true, Usage: Meter(authCalls + 1, req));
        }

        // Reddit Fetch Thread
        var postId = req.PostId ?? throw new SourceException("GatewayInvalidPayload");
        using var fMsg = new HttpRequestMessage(HttpMethod.Get, $"https://oauth.reddit.com/comments/{Uri.EscapeDataString(postId)}?limit=100&sort=old&raw_json=1");
        fMsg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        fMsg.Headers.UserAgent.ParseAdd(userAgent);
        using var fResp = await http.SendAsync(fMsg, ct);
        EnsureUpstreamSuccess(fResp);
        using var fDoc = JsonDocument.Parse(await fResp.Content.ReadAsStringAsync(ct));
        var (contents, hasMore) = ParseRedditListing(postId, fDoc.RootElement);
        return new CrawlGatewayResponse(1, "reddit", "fetch",
            Page: new SourcePage(contents, null, hasMore ? "GatewayCoverageUnverified" : null),
            Complete: !hasMore, Usage: Meter(authCalls + 1, req));
    }

    // 8. Apify Official Free Tier ($5/month free recurring credits for Facebook/TikTok/Threads)
    private async Task<CrawlGatewayResponse> ExecuteApifySocialAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Operation != "fetch" || req.Source is not ("facebook" or "tiktok" or "threads"))
            return Error(req, "GatewayUnsupportedScope", 0);
        if (req.Cursor != null)
            return Error(req, "GatewayUnsupportedScope", 0);
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        var postId = req.PostId ?? throw new SourceException("GatewayInvalidPayload");
        var postUrl = req.SourceUrl ?? CanonicalUrlFromPostId(req.Source, postId);

        var actor = req.Source switch
        {
            "facebook" => secrets.GetValueOrDefault("facebookActor") ?? "apify~facebook-comments-scraper",
            "tiktok" => secrets.GetValueOrDefault("tiktokActor") ?? "clockworks~tiktok-comments-scraper",
            "threads" => secrets.GetValueOrDefault("threadsActor") ?? "apify~threads-scraper",
            _ => throw new SourceException("GatewayUnsupportedScope")
        };
        if (!Regex.IsMatch(actor, "^[A-Za-z0-9_~.-]{3,120}$"))
            throw new SourceException("GatewayInvalidPayload");

        await vault.ReserveQuotaAsync("apify-social", 1, ct);
        object actorInput = req.Source switch
        {
            "facebook" => new { startUrls = new[] { new { url = postUrl } }, resultsLimit = 40, includeNestedComments = true },
            "tiktok" => new { postURLs = new[] { postUrl }, commentsPerPost = 40, maxRepliesPerComment = 5 },
            _ => new { directUrls = new[] { postUrl }, resultsLimit = 40 }
        };

        using var msg = new HttpRequestMessage(HttpMethod.Post, $"https://api.apify.com/v2/acts/{actor}/run-sync-get-dataset-items?timeout=30&clean=true")
        {
            Content = JsonContent.Create(actorInput)
        };
        msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
        using var resp = await http.SendAsync(msg, ct);
        if (resp.StatusCode == HttpStatusCode.PaymentRequired) return Error(req, "QUOTA_EXHAUSTED", 1);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        var contents = NormalizeGenericSocialDataset(req.Source, postId, postUrl, doc.RootElement);
        return new CrawlGatewayResponse(1, req.Source, "fetch",
            Page: new SourcePage(contents, null, "GatewayCoverageUnverified"),
            Complete: false, Usage: Meter(1, req));
    }

    // 9. ScrapeCreators Social API (Free Trial Credits)
    private async Task<CrawlGatewayResponse> ExecuteScrapeCreatorsAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Operation != "fetch" || req.Source is not ("tiktok" or "facebook" or "threads" or "reddit"))
            return Error(req, "GatewayUnsupportedScope", 0);
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        var postId = req.PostId ?? throw new SourceException("GatewayInvalidPayload");
        var postUrl = req.SourceUrl ?? CanonicalUrlFromPostId(req.Source, postId);

        await vault.ReserveQuotaAsync("scrapecreators-social", 1, ct);
        var endpoint = req.Source switch
        {
            "tiktok" => $"https://api.scrapecreators.com/v1/tiktok/video/comments?url={Uri.EscapeDataString(postUrl)}",
            "facebook" => $"https://api.scrapecreators.com/v1/facebook/post/comments?url={Uri.EscapeDataString(postUrl)}",
            "threads" => $"https://api.scrapecreators.com/v1/threads/post?url={Uri.EscapeDataString(postUrl)}",
            _ => $"https://api.scrapecreators.com/v1/reddit/post/comments?url={Uri.EscapeDataString(postUrl)}"
        };
        if (!string.IsNullOrWhiteSpace(req.Cursor)) endpoint += "&cursor=" + Uri.EscapeDataString(req.Cursor);

        using var msg = new HttpRequestMessage(HttpMethod.Get, endpoint);
        msg.Headers.Add("x-api-key", apiKey);
        using var resp = await http.SendAsync(msg, ct);
        if (resp.StatusCode == HttpStatusCode.PaymentRequired) return Error(req, "QUOTA_EXHAUSTED", 1);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        var contents = NormalizeGenericSocialDataset(req.Source, postId, postUrl, doc.RootElement, includePost: req.Cursor == null);
        var next = JStr(doc.RootElement, "cursor") ?? JStr(doc.RootElement, "next_cursor");
        if (next == req.Cursor || string.IsNullOrWhiteSpace(next)) next = null;
        return new CrawlGatewayResponse(1, req.Source, "fetch",
            Page: new SourcePage(contents, next, next == null ? "GatewayCoverageUnverified" : null),
            Complete: false, Usage: Meter(1, req));
    }

    // 10. EnsembleData Social API (Free Trial Units)
    private async Task<CrawlGatewayResponse> ExecuteEnsembleDataAsync(Dictionary<string, string> secrets, CrawlGatewayRequest req, CancellationToken ct)
    {
        if (req.Operation != "fetch" || req.Source is not ("tiktok" or "threads" or "youtube" or "reddit"))
            return Error(req, "GatewayUnsupportedScope", 0);
        var apiKey = secrets.GetValueOrDefault("apiKey") ?? throw new SourceException("GatewayNotInstalled");
        var postId = req.PostId ?? throw new SourceException("GatewayInvalidPayload");
        var postUrl = req.SourceUrl ?? CanonicalUrlFromPostId(req.Source, postId);

        await vault.ReserveQuotaAsync("ensembledata-social", 1, ct);
        var cursor = req.Cursor ?? "0";
        var endpoint = req.Source switch
        {
            "tiktok" => $"https://ensembledata.com/apis/tt/post/comments?aweme_id={Uri.EscapeDataString(postId)}&cursor={Uri.EscapeDataString(cursor)}&token={Uri.EscapeDataString(apiKey)}",
            "youtube" => $"https://ensembledata.com/apis/yt/video/comments?id={Uri.EscapeDataString(postId)}&cursor={Uri.EscapeDataString(cursor)}&token={Uri.EscapeDataString(apiKey)}",
            "threads" => $"https://ensembledata.com/apis/threads/post/replies?id={Uri.EscapeDataString(postId)}&token={Uri.EscapeDataString(apiKey)}",
            _ => $"https://ensembledata.com/apis/reddit/post/comments?id={Uri.EscapeDataString(postId)}&token={Uri.EscapeDataString(apiKey)}"
        };

        using var resp = await http.GetAsync(endpoint, ct);
        if ((int)resp.StatusCode is 402 or 465) return Error(req, "QUOTA_EXHAUSTED", 1);
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        var dataEl = doc.RootElement.TryGetProperty("data", out var d) ? d : doc.RootElement;
        var contents = NormalizeGenericSocialDataset(req.Source, postId, postUrl, dataEl, includePost: req.Cursor == null);
        var next = JStr(dataEl, "nextCursor") ?? JStr(dataEl, "cursor");
        if (next == req.Cursor || next == "0" || string.IsNullOrWhiteSpace(next)) next = null;
        return new CrawlGatewayResponse(1, req.Source, "fetch",
            Page: new SourcePage(contents, next, next == null ? "GatewayCoverageUnverified" : null),
            Complete: false, Usage: Meter(1, req));
    }

    // --- Shared Normalization & Validation Helpers ---
    private CrawlGatewayResponse ParseDiscoveryResults(CrawlGatewayRequest req, JsonElement root, string arrayProp, string urlProp, string titleProp, string snippetProp)
    {
        var urls = new List<string>();
        var hits = new List<NativeSearchHit>();
        var seenIds = new HashSet<string>(StringComparer.Ordinal);
        if (root.TryGetProperty(arrayProp, out var arr) && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var row in arr.EnumerateArray())
            {
                var rawUrl = JStr(row, urlProp);
                if (CanonicalizeDiscoveredUrl(req.Source, rawUrl) is not var (canonical, postId)) continue;
                if (!seenIds.Add(postId)) continue;
                urls.Add(canonical);
                hits.Add(new NativeSearchHit(canonical, urls.Count, Clip(JStr(row, titleProp), 500), Clip(JStr(row, snippetProp), 1000)));
                if (urls.Count >= req.Limit) break;
            }
        }
        return new CrawlGatewayResponse(1, req.Source, "search",
            Search: new SocialSearchResult(urls.ToArray(), urls.Count == 0 ? null : "GatewayDiscoveryOnly", hits.ToArray(), req.Query, Ranking: "gateway-discovery", TimeRange: req.TimeRange),
            Complete: true, Usage: Meter(1, req));
    }

    public static (string Url, string PostId)? CanonicalizeDiscoveredUrl(string source, string? rawUrl)
    {
        if (string.IsNullOrWhiteSpace(rawUrl) || rawUrl.Length > 2048 || !Uri.TryCreate(rawUrl.Trim(), UriKind.Absolute, out var uri))
            return null;
        if (uri.Scheme != "https") return null;
        try
        {
            var id = SourceIds.Parse(source, uri.ToString());
            return (CanonicalUrlFromPostId(source, id, uri), id);
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    private static string CanonicalUrlFromPostId(string source, string id, Uri? original = null) => source switch
    {
        "youtube" => "https://www.youtube.com/watch?v=" + id,
        "reddit" or "reddit-archive" => $"https://www.reddit.com/comments/{id}/",
        "hackernews" => "https://news.ycombinator.com/item?id=" + id,
        "tiktok" => original != null && original.Host.EndsWith("tiktok.com", StringComparison.OrdinalIgnoreCase) && original.AbsolutePath.Contains("/video/", StringComparison.Ordinal)
            ? $"https://www.tiktok.com{original.AbsolutePath.TrimEnd('/')}"
            : $"https://www.tiktok.com/@tiktok/video/{id}",
        "threads" => original != null && (original.Host.EndsWith("threads.com", StringComparison.OrdinalIgnoreCase) || original.Host.EndsWith("threads.net", StringComparison.OrdinalIgnoreCase))
            ? $"https://www.threads.com{original.AbsolutePath.TrimEnd('/')}"
            : $"https://www.threads.com/t/{id}",
        "facebook" => original != null && original.Host.EndsWith("facebook.com", StringComparison.OrdinalIgnoreCase)
            ? (original.AbsolutePath is "/story.php" or "/permalink.php" ? $"https://www.facebook.com/permalink.php?story_fbid={id}&id=1" : $"https://www.facebook.com{original.AbsolutePath}")
            : $"https://www.facebook.com/1/posts/{id}/",
        _ => throw new ArgumentException("Unsupported source")
    };

    private static List<Content> NormalizeGenericSocialDataset(string source, string postId, string postUrl, JsonElement root, bool includePost = true)
    {
        var postKey = SourceIds.PostKey(source, postId);
        var postExt = source is "youtube" or "tiktok" ? "v_" + postId : "t3_" + postId;
        var commentPrefix = source is "youtube" or "tiktok" ? "c_" : "t1_";
        var contents = new List<Content>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        if (includePost)
        {
            var title = root.ValueKind == JsonValueKind.Object ? JStr(root, "title") : null;
            var desc = root.ValueKind == JsonValueKind.Object ? (JStr(root, "description") ?? JStr(root, "text") ?? JStr(root, "caption")) : null;
            contents.Add(new Content
            {
                Id = postKey,
                Source = source,
                ExternalId = postExt,
                PostId = postKey,
                Kind = "Post",
                Title = Clip(title, 1000),
                Body = Clip(desc, 200000),
                Permalink = CanonicalUrlFromPostId(source, postId, Uri.TryCreate(postUrl, UriKind.Absolute, out var u) ? u : null)
            });
            seen.Add(postKey);
        }

        IEnumerable<JsonElement> Items()
        {
            if (root.ValueKind == JsonValueKind.Array) return root.EnumerateArray();
            if (root.ValueKind == JsonValueKind.Object)
            {
                foreach (var key in new[] { "comments", "replies", "items", "data" })
                    if (root.TryGetProperty(key, out var arr) && arr.ValueKind == JsonValueKind.Array)
                        return arr.EnumerateArray();
            }
            return [];
        }

        var idx = 0;
        foreach (var item in Items())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var body = JStr(item, "text") ?? JStr(item, "body") ?? JStr(item, "comment") ?? JStr(item, "content");
            if (string.IsNullOrWhiteSpace(body)) continue;
            var rawCid = CleanToken(JStr(item, "cid") ?? JStr(item, "id") ?? JStr(item, "commentId") ?? JStr(item, "pk")) ?? $"idx{++idx}";
            var cid = $"{source}:{commentPrefix}{rawCid}";
            if (!seen.Add(cid)) continue;

            var rawParent = CleanToken(JStr(item, "parentId") ?? JStr(item, "reply_to_reply_id") ?? JStr(item, "parentCommentId"));
            var parentKey = string.IsNullOrWhiteSpace(rawParent) || rawParent == "0" || rawParent == postId
                ? postKey
                : $"{source}:{commentPrefix}{rawParent}";
            if (parentKey == cid) parentKey = postKey;

            var author = JStr(item, "author") ?? JStr(item, "profileName") ?? JStr(item, "ownerUsername")
                ?? (item.TryGetProperty("user", out var uObj) && uObj.ValueKind == JsonValueKind.Object ? (JStr(uObj, "unique_id") ?? JStr(uObj, "username") ?? JStr(uObj, "nickname")) : null);

            contents.Add(new Content
            {
                Id = cid,
                Source = source,
                ExternalId = commentPrefix + rawCid,
                PostId = postKey,
                ParentId = parentKey,
                Kind = "Comment",
                Body = Clip(body, 200000),
                Author = Clip(author, 128),
                Score = JInt(item, "likesCount") ?? JInt(item, "digg_count") ?? JInt(item, "diggCount") ?? JInt(item, "like_count") ?? JInt(item, "score"),
                CreatedUtc = JDate(item, "date") ?? JDate(item, "timestamp") ?? JUnix(item, "create_time") ?? JUnix(item, "created_utc")
            });
            if (contents.Count >= 200) break;
        }
        return contents;
    }

    private static (List<Content> Contents, bool HasMore) ParseRedditListing(string postId, JsonElement root)
    {
        var postKey = "reddit:t3_" + postId;
        var results = new List<Content>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var hasMore = false;

        void Walk(JsonElement node)
        {
            if (node.ValueKind == JsonValueKind.Array)
            {
                foreach (var el in node.EnumerateArray()) Walk(el);
                return;
            }
            if (node.ValueKind != JsonValueKind.Object) return;
            var kind = JStr(node, "kind");
            if (kind == "more")
            {
                hasMore = true;
                return;
            }
            if (kind == "Listing" && node.TryGetProperty("data", out var lData) && lData.TryGetProperty("children", out var ch))
            {
                Walk(ch);
                return;
            }
            if (kind is "t3" or "t1" && node.TryGetProperty("data", out var d))
            {
                var rawId = CleanToken(JStr(d, "id"));
                if (rawId == null) return;
                if (kind == "t3" && rawId != postId) return;
                var extId = (kind == "t3" ? "t3_" : "t1_") + rawId;
                var fullId = "reddit:" + extId;
                if (seen.Add(fullId))
                {
                    var parentRaw = JStr(d, "parent_id") ?? "";
                    var parentId = kind == "t3" ? null : parentRaw.StartsWith("t1_", StringComparison.Ordinal) ? "reddit:" + parentRaw : postKey;
                    var body = JStr(d, kind == "t3" ? "selftext" : "body");
                    var deleted = body is "[deleted]" or "[removed]" || !string.IsNullOrWhiteSpace(JStr(d, "removed_by_category"));
                    results.Add(new Content
                    {
                        Id = fullId,
                        Source = "reddit",
                        ExternalId = extId,
                        PostId = postKey,
                        ParentId = parentId,
                        Kind = kind == "t3" ? "Post" : "Comment",
                        Title = deleted || kind != "t3" ? null : Clip(JStr(d, "title"), 1000),
                        Body = deleted ? null : Clip(body, 200000),
                        Author = deleted ? null : Clip(JStr(d, "author"), 128),
                        Community = Clip(JStr(d, "subreddit"), 128),
                        Score = deleted ? null : JInt(d, "score"),
                        ReportedComments = deleted || kind != "t3" ? null : JInt(d, "num_comments"),
                        Availability = deleted ? (body == "[deleted]" ? "Deleted" : "Removed") : "Available",
                        CreatedUtc = JUnix(d, "created_utc"),
                        Permalink = kind == "t3" ? $"https://www.reddit.com/comments/{postId}/" : null
                    });
                }
                if (d.TryGetProperty("replies", out var replies) && replies.ValueKind == JsonValueKind.Object)
                    Walk(replies);
            }
        }
        Walk(root);
        return (results, hasMore);
    }

    private async Task<(string Token, int Calls)> GetRedditBearerAsync(string clientId, string clientSecret, string? refreshToken, string userAgent, CancellationToken ct)
    {
        var cacheKey = clientId + ":" + (refreshToken?.GetHashCode() ?? 0);
        if (redditTokens.TryGetValue(cacheKey, out var entry) && entry.ExpiresUtc > DateTime.UtcNow.AddMinutes(1))
            return (entry.Token, 0);

        await vault.ReserveQuotaAsync("reddit-oauth", 1, ct);
        using var msg = new HttpRequestMessage(HttpMethod.Post, "https://www.reddit.com/api/v1/access_token");
        var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{clientId}:{clientSecret}"));
        msg.Headers.Authorization = new AuthenticationHeaderValue("Basic", basic);
        msg.Headers.UserAgent.ParseAdd(userAgent);
        msg.Content = new FormUrlEncodedContent(string.IsNullOrWhiteSpace(refreshToken)
            ? [new KeyValuePair<string, string>("grant_type", "client_credentials")]
            : [new KeyValuePair<string, string>("grant_type", "refresh_token"), new KeyValuePair<string, string>("refresh_token", refreshToken)]);

        using var resp = await http.SendAsync(msg, ct);
        if (resp.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            throw new SourceException("SourceAccessDenied");
        EnsureUpstreamSuccess(resp);
        using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
        var token = JStr(doc.RootElement, "access_token") ?? throw new SourceException("GatewayUnavailable");
        var ttl = JInt(doc.RootElement, "expires_in") ?? 3600;
        redditTokens[cacheKey] = (token, DateTime.UtcNow.AddSeconds(Math.Clamp(ttl - 60, 60, 7200)));
        return (token, 1);
    }

    private async Task<JsonDocument> SendGoogleJsonAsync(string url, string apiKey, CancellationToken ct)
    {
        using var msg = new HttpRequestMessage(HttpMethod.Get, url);
        msg.Headers.Add("X-Goog-Api-Key", apiKey);
        using var resp = await http.SendAsync(msg, ct);
        if (resp.StatusCode == HttpStatusCode.Forbidden)
        {
            var body = await resp.Content.ReadAsStringAsync(ct);
            if (body.Contains("quotaExceeded", StringComparison.OrdinalIgnoreCase) || body.Contains("dailyLimitExceeded", StringComparison.OrdinalIgnoreCase))
                throw new SourceException("GatewayQuotaExhausted");
            throw new SourceException("SourceAccessDenied");
        }
        EnsureUpstreamSuccess(resp);
        return JsonDocument.Parse(await resp.Content.ReadAsStringAsync(ct));
    }

    private static void EnsureUpstreamSuccess(HttpResponseMessage resp)
    {
        if (resp.IsSuccessStatusCode) return;
        DateTime? retryAfterUtc = null;
        if (resp.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.ServiceUnavailable)
        {
            var header = resp.Headers.RetryAfter;
            var now = DateTime.UtcNow;
            retryAfterUtc = header?.Date?.UtcDateTime;
            if (header?.Delta is { } delay)
                retryAfterUtc = delay < DateTime.MaxValue - now ? now.Add(delay) : DateTime.MaxValue;
        }
        throw new SourceException(resp.StatusCode switch
        {
            HttpStatusCode.TooManyRequests => "SourceRateLimited",
            HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => "SourceAccessDenied",
            HttpStatusCode.NotFound => "SourceNotFound",
            HttpStatusCode.PaymentRequired => "GatewayQuotaExhausted",
            _ => "GatewayUnavailable"
        }) { RetryAfterUtc = retryAfterUtc };
    }

    private static string BuildSiteSearchQuery(string source, string query) => source switch
    {
        "facebook" => $"{query} (site:facebook.com/*/posts/ OR site:facebook.com/groups/*/posts/ OR site:facebook.com/permalink.php)",
        "tiktok" => $"{query} site:tiktok.com/@*/video/",
        "threads" => $"{query} (site:threads.com/@*/post/ OR site:threads.net/@*/post/)",
        "reddit" => $"{query} site:reddit.com/r/*/comments/",
        "youtube" => $"{query} site:youtube.com/watch",
        _ => query
    };

    private static string[] PlatformDomains(string source) => source switch
    {
        "facebook" => ["facebook.com", "www.facebook.com"],
        "tiktok" => ["tiktok.com", "www.tiktok.com"],
        "threads" => ["threads.com", "www.threads.com", "threads.net"],
        "reddit" => ["reddit.com", "www.reddit.com"],
        "youtube" => ["youtube.com", "www.youtube.com"],
        _ => []
    };

    private static DateTime? PublishedAfter(string range) => range switch
    {
        "hour" => DateTime.UtcNow.AddHours(-1),
        "day" => DateTime.UtcNow.AddDays(-1),
        "week" => DateTime.UtcNow.AddDays(-7),
        "month" => DateTime.UtcNow.AddMonths(-1),
        "year" => DateTime.UtcNow.AddYears(-1),
        _ => null
    };

    private static string? SerperTbs(string range) => range switch
    {
        "hour" => "qdr:h", "day" => "qdr:d", "week" => "qdr:w", "month" => "qdr:m", "year" => "qdr:y", _ => null
    };

    private static string? BraveFreshness(string range) => range switch
    {
        "day" => "pd", "week" => "pw", "month" => "pm", "year" => "py", _ => null
    };

    private static CrawlGatewayUsage Meter(int used, CrawlGatewayRequest req) =>
        new(Math.Max(0, used), Math.Clamp(req.MaxRequests, 1, 64), "upstream-http-attempt", "metered-api-calls");

    private static CrawlGatewayResponse Error(CrawlGatewayRequest req, string code, int used) =>
        new(1, req.Source, req.Operation, ErrorCode: code, Usage: Meter(used, req));

    private static string? CleanToken(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        var clean = Regex.Replace(s.Trim(), "[^A-Za-z0-9_.-]", "_");
        return clean.Length is > 0 and <= 96 ? clean : clean.Length > 96 ? clean[..96] : null;
    }
    private static string? Clip(string? s, int max) => string.IsNullOrEmpty(s) ? null : (s.Length <= max ? s : s[..max]);
    private static string? JStr(JsonElement el, string prop) =>
        el.ValueKind == JsonValueKind.Object && el.TryGetProperty(prop, out var v) ? v.ValueKind switch
        {
            JsonValueKind.String => v.GetString(),
            JsonValueKind.Number => v.GetRawText(),
            _ => null
        } : null;
    private static int? JInt(JsonElement el, string prop)
    {
        if (el.ValueKind != JsonValueKind.Object || !el.TryGetProperty(prop, out var v)) return null;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out var n) && n is >= int.MinValue and <= int.MaxValue) return (int)n;
        if (v.ValueKind == JsonValueKind.String && int.TryParse(v.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed)) return parsed;
        return null;
    }
    private static DateTime? JDate(JsonElement el, string prop) =>
        JStr(el, prop) is { } s && DateTimeOffset.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var dto) ? dto.UtcDateTime : null;
    private static DateTime? JUnix(JsonElement el, string prop)
    {
        if (el.ValueKind != JsonValueKind.Object || !el.TryGetProperty(prop, out var v)) return null;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var sec) && sec is > 0 and < 4102444800) return DateTime.UnixEpoch.AddSeconds(sec);
        return null;
    }

    public void Dispose()
    {
        if (customHttp == null) http.Dispose();
    }
}
