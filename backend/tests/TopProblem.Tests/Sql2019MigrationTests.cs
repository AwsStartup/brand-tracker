using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class Sql2019MigrationTests
{
    [SqlFact]
    public async Task WorkspaceBackfillAcceptsWhitespaceArraysAndRejectsObjectsScalarsAndInvalidJson()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var user = new BusinessUser { Email = Guid.NewGuid() + "@example.test", PasswordHash = "unused", SecurityStamp = Guid.NewGuid().ToString() };
        var workspace = new Workspace { OwnerUserId = user.Id, Name = "Migration fixture" };
        db.AddRange(user, workspace);
        var rootIds = Enumerable.Range(0, 5).Select(n => "youtube:v_fixture" + n).ToArray();
        foreach (var id in rootIds)
            db.Add(new Content { Id = id, Source = "youtube", ExternalId = id[8..], Kind = "Post", PostId = id, Body = "Synthetic migration fixture", ExpiresUtc = DateTime.UtcNow.AddHours(1) });
        string[] documents = [JsonSerializer.Serialize(new[] { rootIds[0] }), "\t\r\n " + JsonSerializer.Serialize(new[] { rootIds[1] }),
            JsonSerializer.Serialize(new { root = rootIds[2] }), JsonSerializer.Serialize(rootIds[3]), "invalid-json"];
        for (var n = 0; n < documents.Length; n++) db.Add(new LiveResearchRun { UserId = user.Id, OwnerKey = user.Id.ToString("N"),
            RequestKey = "sql2019-" + n, PostIdsJson = documents[n] });
        await db.SaveChangesAsync();
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync("20261107140412_CommercialWorkspaces");
        await migrator.MigrateAsync(); db.ChangeTracker.Clear();
        var admitted = await db.WorkspaceContentGrants.OrderBy(g => g.ContentId).Select(g => g.ContentId).ToArrayAsync();
        Assert.Equal(rootIds.Take(2), admitted);
        Assert.Equal(5, await db.Contents.CountAsync());
    }
}
