using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class CrawlVaultEndpoints
{
    public static void MapCrawlVaultEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/crawl-apis", async (HttpContext c, SystemConfigService config, CrawlApiVault vault, CancellationToken ct) =>
        {
            await config.RequireAdmin(BusinessEndpoints.UserId(c), ct);
            var providers = await vault.ListAsync(ct);
            return Results.Ok(new { serverUtc = DateTime.UtcNow, providers });
        });

        app.MapPut("/api/admin/crawl-apis/{providerId}", async (string providerId, CrawlApiUpdateInput input, HttpContext c, SystemConfigService config, CrawlApiVault vault, CancellationToken ct) =>
        {
            var actor = BusinessEndpoints.UserId(c);
            await config.RequireAdmin(actor, ct);
            var updated = await vault.UpsertAsync(actor, providerId, input, ct);
            return Results.Ok(updated);
        });

        app.MapDelete("/api/admin/crawl-apis/{providerId}/secrets", async (string providerId, HttpContext c, SystemConfigService config, CrawlApiVault vault, CancellationToken ct) =>
        {
            var actor = BusinessEndpoints.UserId(c);
            await config.RequireAdmin(actor, ct);
            await vault.ClearSecretsAsync(actor, providerId, ct);
            return Results.NoContent();
        });

        app.MapPost("/api/admin/crawl-apis/{providerId}/probe", async (string providerId, HttpContext c, SystemConfigService config, CrawlApiVault vault, ICrawlGatewayTransport transport, CancellationToken ct) =>
        {
            var actor = BusinessEndpoints.UserId(c);
            await config.RequireAdmin(actor, ct);
            var spec = CrawlApiCatalog.Find(providerId) ?? throw new ArgumentException("Provider không hợp lệ.");

            var def = new CrawlGatewayDefinition
            {
                Id = spec.Id,
                Endpoint = CrawlApiVault.ManagedScheme + spec.Id,
                PublicDiscovery = spec.PublicDiscovery,
                SearchSources = spec.SearchSources,
                FetchSources = spec.FetchSources,
                TimeoutSeconds = 20
            };

            try
            {
                CrawlGatewayResponse resp;
                if (spec.SearchSources.Length > 0)
                {
                    var probeSource = spec.SearchSources[0];
                    resp = await transport.SendAsync(def, new CrawlGatewayRequest("search", probeSource, Query: "Amazon Web Services", Limit: 2, MaxRequests: spec.Id == "reddit-oauth" ? 2 : 1), ct);
                }
                else
                {
                    // For fetch-only providers, verify configured readiness without burning actor run credits unless valid
                    _ = await vault.LoadReadyAsync(spec.Id, ct);
                    const string detail = "Đã đọc cấu hình. Kết nối tới nhà cung cấp cần được xác nhận bằng một lượt fetch.";
                    await vault.RecordProbeAsync(spec.Id, "Configured", detail, ct);
                    return Results.Ok(new { providerId = spec.Id, state = "Configured", message = detail });
                }

                if (resp.ErrorCode != null)
                {
                    var errMsg = $"Upstream trả mã: {resp.ErrorCode}";
                    await vault.RecordProbeAsync(spec.Id, "Degraded", errMsg, ct);
                    return Results.Ok(new { providerId = spec.Id, state = "Degraded", message = errMsg });
                }

                var hitCount = resp.Search?.Urls.Length ?? resp.Page?.Contents.Count ?? 0;
                var msg = $"Kết nối thành công · nhận {hitCount} kết quả mẫu.";
                await vault.RecordProbeAsync(spec.Id, "Ready", msg, ct);
                return Results.Ok(new { providerId = spec.Id, state = "Ready", message = msg, sampleCount = hitCount });
            }
            catch (SourceException ex)
            {
                var msg = $"Kiểm tra dừng với mã: {ex.Code}";
                var state = ex.Code == "GatewayNotInstalled" ? "NotConfigured" : "Failed";
                await vault.RecordProbeAsync(spec.Id, state, msg, ct);
                return Results.Ok(new { providerId = spec.Id, state, errorCode = ex.Code, message = msg });
            }
        });

        // Phase 2: Encrypted Cookie & Playwright Session Vault Endpoints
        app.MapGet("/api/admin/crawl-sessions", async (HttpContext c, SystemConfigService config, EncryptedSessionVault sessions, CancellationToken ct) =>
        {
            await config.RequireAdmin(BusinessEndpoints.UserId(c), ct);
            return Results.Ok(new { serverUtc = DateTime.UtcNow, sessions = await sessions.ListAsync(ct) });
        });

        app.MapPut("/api/admin/crawl-sessions/{source}", async (string source, CrawlSessionImportInput input, HttpContext c, SystemConfigService config, EncryptedSessionVault sessions, CancellationToken ct) =>
        {
            var actor = BusinessEndpoints.UserId(c);
            await config.RequireAdmin(actor, ct);
            var status = await sessions.ImportAsync(actor, source, input, ct);
            return Results.Ok(status);
        });

        app.MapDelete("/api/admin/crawl-sessions/{source}", async (string source, HttpContext c, SystemConfigService config, EncryptedSessionVault sessions, CancellationToken ct) =>
        {
            var actor = BusinessEndpoints.UserId(c);
            await config.RequireAdmin(actor, ct);
            await sessions.DeleteAsync(actor, source, ct);
            return Results.NoContent();
        });
    }
}
