using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

internal static class StartupInitializer
{
    public static void ConfigureFrontendWebRoot(this WebApplication app)
    {
        // Source checkout serves the compiled frontend/public directory directly; published builds use bundled wwwroot.
        var frontendRoot = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "../../../frontend/public"));
        if (Directory.Exists(frontendRoot))
        {
            app.Environment.WebRootPath = frontendRoot;
            app.Environment.WebRootFileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(frontendRoot);
        }
    }

    /// <summary>
    /// Runs migrations, optional CLI bootstrap commands, and startup storage/vault synchronization.
    /// Returns true if the process handled a one-shot CLI mode (--migrate / --bootstrap-admin) and should exit.
    /// </summary>
    public static async Task<bool> RunStartupInitializationAsync(
        this WebApplication app,
        IConfiguration configuration,
        string[] args,
        BootstrapContext ctx)
    {
        if (configuration.GetValue<bool>("Database:AutoMigrate") || args.Contains("--migrate") || args.Contains("--bootstrap-admin"))
        {
            using var scope = app.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ProblemDbContext>();
            await db.Database.MigrateAsync();
            if (ctx.SearchOptions.FullTextEnabled)
            {
                await db.Database.ExecuteSqlRawAsync("""
                    IF FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') <> 1 OR FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') IS NULL
                        THROW 51000, 'Full-Text Search is not installed; disable Search:FullTextEnabled or install it.', 1;
                    IF NOT EXISTS (SELECT 1 FROM sys.fulltext_catalogs WHERE name = 'TopProblemSearch') CREATE FULLTEXT CATALOG TopProblemSearch;
                    IF NOT EXISTS (SELECT 1 FROM sys.fulltext_indexes WHERE object_id = OBJECT_ID('Contents'))
                        CREATE FULLTEXT INDEX ON Contents(Title LANGUAGE 1033, Body LANGUAGE 1033) KEY INDEX PK_Contents ON TopProblemSearch WITH CHANGE_TRACKING AUTO, STOPLIST = OFF;
                    """);
            }
        }

        if (args.Contains("--migrate"))
            return true;

        if (args.Contains("--bootstrap-admin"))
        {
            using var scope = app.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ProblemDbContext>();
            if (await db.BusinessUsers.AnyAsync(x => x.Role == "Admin"))
                throw new InvalidOperationException("Admin already exists; bootstrap refused.");
            var password = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));
            var account = await scope.ServiceProvider.GetRequiredService<AccountService>()
                .Register(new("admin@brandtracker.local", "Quản trị BrandTracker", password), default, "Admin");
            var output = Path.GetFullPath(configuration["Business:BootstrapFile"] ?? Path.Combine(app.Environment.ContentRootPath, "../../../artifacts/admin-bootstrap.txt"));
            Directory.CreateDirectory(Path.GetDirectoryName(output)!);
            await File.WriteAllTextAsync(output, $"Local administrator\nEmail: {account.Email}\nPassword: {password}\nChange your password in /account after first login. Do not commit or share this file.\n");
            Console.WriteLine($"Admin created. Credentials saved to {output}");
            return true;
        }

        // Apply storage policy before accepting reads or starting background cleanup.
        using (var storageScope = app.Services.CreateScope())
        {
            var startupDb = storageScope.ServiceProvider.GetRequiredService<ProblemDbContext>();
            await ContentStoragePolicy.PreserveAvailableAsync(startupDb, ctx.ContentStorageOptions, CancellationToken.None);
            await EvidenceRevisionUpgrade.RunAsync(startupDb, ctx.IntelligenceOptions.MaxContextChars, CancellationToken.None);
            try
            {
                if (!await startupDb.CrawlApiProviders.AnyAsync(x => x.ProviderId == "hn-algolia"))
                {
                    startupDb.CrawlApiProviders.Add(new TopProblem.Core.CrawlApiProviderRow
                    {
                        ProviderId = "hn-algolia",
                        Enabled = true,
                        DailyQuotaLimit = 5000,
                        MonthlyQuotaLimit = 100000,
                        WarningPercent = 80,
                        CutoffPercent = 95,
                    });
                    await startupDb.SaveChangesAsync();
                    storageScope.ServiceProvider.GetService<CrawlApiVault>()?.InvalidateCache();
                }
                await storageScope.ServiceProvider.GetRequiredService<EncryptedSessionVault>().SyncAllToRuntimeAsync(CancellationToken.None);
            }
            catch
            {
                /* Table may not exist if AutoMigrate=false on legacy un-migrated test DB */
            }
        }

        return false;
    }
}
