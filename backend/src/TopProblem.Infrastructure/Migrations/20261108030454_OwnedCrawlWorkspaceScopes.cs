using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class OwnedCrawlWorkspaceScopes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_WorkspaceCollectionItems_Origin",
                table: "WorkspaceCollectionItems");

            migrationBuilder.AddColumn<Guid>(
                name: "OwnedCrawlId",
                table: "WorkspaceCollectionItems",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "WorkspaceCrawlScopes",
                columns: table => new
                {
                    CrawlRunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequiredContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: true, collation: "Latin1_General_100_BIN2"),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceCrawlScopes", x => x.CrawlRunId);
                    table.UniqueConstraint("AK_WorkspaceCrawlScopes_CrawlRunId_WorkspaceId_UserId", x => new { x.CrawlRunId, x.WorkspaceId, x.UserId });
                    table.ForeignKey(
                        name: "FK_WorkspaceCrawlScopes_CrawlRuns_CrawlRunId",
                        column: x => x.CrawlRunId,
                        principalTable: "CrawlRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkspaceCrawlScopes_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_OwnedCrawlId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems",
                columns: new[] { "OwnedCrawlId", "WorkspaceId", "UserId" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_WorkspaceCollectionItems_Origin",
                table: "WorkspaceCollectionItems",
                sql: "([LiveRunId] IS NOT NULL AND [LiveRunId]=[RunId] AND [LegacyReviewId] IS NULL AND [OwnedCrawlId] IS NULL) OR ([LegacyReviewId] IS NOT NULL AND [LegacyReviewId]=[RunId] AND [LiveRunId] IS NULL AND [OwnedCrawlId] IS NULL) OR ([OwnedCrawlId] IS NOT NULL AND [OwnedCrawlId]=[RunId] AND [CrawlRunId] IS NOT NULL AND [OwnedCrawlId]=[CrawlRunId] AND [LiveRunId] IS NULL AND [LegacyReviewId] IS NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCrawlScopes_WorkspaceId_UserId",
                table: "WorkspaceCrawlScopes",
                columns: new[] { "WorkspaceId", "UserId" });

            migrationBuilder.AddForeignKey(
                name: "FK_WorkspaceCollectionItems_WorkspaceCrawlScopes_OwnedCrawlId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems",
                columns: new[] { "OwnedCrawlId", "WorkspaceId", "UserId" },
                principalTable: "WorkspaceCrawlScopes",
                principalColumns: new[] { "CrawlRunId", "WorkspaceId", "UserId" },
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Rollback removes only the newly introduced access metadata, never source contents or crawl history.
            migrationBuilder.Sql("DELETE g FROM WorkspaceContentGrants g JOIN WorkspaceCollectionItems i ON i.WorkspaceId=g.WorkspaceId AND i.RunId=g.AdmissionRunId AND i.ContentId=g.ContentId WHERE i.OwnedCrawlId IS NOT NULL; DELETE FROM WorkspaceCollectionItems WHERE OwnedCrawlId IS NOT NULL;");
            migrationBuilder.DropForeignKey(
                name: "FK_WorkspaceCollectionItems_WorkspaceCrawlScopes_OwnedCrawlId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropTable(
                name: "WorkspaceCrawlScopes");

            migrationBuilder.DropIndex(
                name: "IX_WorkspaceCollectionItems_OwnedCrawlId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_WorkspaceCollectionItems_Origin",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropColumn(
                name: "OwnedCrawlId",
                table: "WorkspaceCollectionItems");

            migrationBuilder.AddCheckConstraint(
                name: "CK_WorkspaceCollectionItems_Origin",
                table: "WorkspaceCollectionItems",
                sql: "([LiveRunId] IS NOT NULL AND [LiveRunId]=[RunId] AND [LegacyReviewId] IS NULL) OR ([LegacyReviewId] IS NOT NULL AND [LegacyReviewId]=[RunId] AND [LiveRunId] IS NULL)");
        }
    }
}
