using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ReviewedLegacyContent : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_WorkspaceCollectionItems_LiveResearchRuns_RunId_OwnerKey",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropIndex(
                name: "IX_WorkspaceCollectionItems_RunId_OwnerKey",
                table: "WorkspaceCollectionItems");

            migrationBuilder.AddColumn<Guid>(
                name: "LegacyReviewId",
                table: "WorkspaceCollectionItems",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "LiveRunId",
                table: "WorkspaceCollectionItems",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "WorkspaceLegacyReviews",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequestHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    ImportedRoots = table.Column<int>(type: "int", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceLegacyReviews", x => x.Id);
                    table.UniqueConstraint("AK_WorkspaceLegacyReviews_Id_WorkspaceId_UserId", x => new { x.Id, x.WorkspaceId, x.UserId });
                    table.ForeignKey(
                        name: "FK_WorkspaceLegacyReviews_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_LegacyReviewId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems",
                columns: new[] { "LegacyReviewId", "WorkspaceId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_LiveRunId_OwnerKey",
                table: "WorkspaceCollectionItems",
                columns: new[] { "LiveRunId", "OwnerKey" });

            migrationBuilder.Sql("EXEC(N'UPDATE [WorkspaceCollectionItems] SET [LiveRunId]=[RunId]');");

            migrationBuilder.AddCheckConstraint(
                name: "CK_WorkspaceCollectionItems_Origin",
                table: "WorkspaceCollectionItems",
                sql: "([LiveRunId] IS NOT NULL AND [LiveRunId]=[RunId] AND [LegacyReviewId] IS NULL) OR ([LegacyReviewId] IS NOT NULL AND [LegacyReviewId]=[RunId] AND [LiveRunId] IS NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceLegacyReviews_WorkspaceId_UserId",
                table: "WorkspaceLegacyReviews",
                columns: new[] { "WorkspaceId", "UserId" });

            migrationBuilder.AddForeignKey(
                name: "FK_WorkspaceCollectionItems_LiveResearchRuns_LiveRunId_OwnerKey",
                table: "WorkspaceCollectionItems",
                columns: new[] { "LiveRunId", "OwnerKey" },
                principalTable: "LiveResearchRuns",
                principalColumns: new[] { "Id", "OwnerKey" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_WorkspaceCollectionItems_WorkspaceLegacyReviews_LegacyReviewId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems",
                columns: new[] { "LegacyReviewId", "WorkspaceId", "UserId" },
                principalTable: "WorkspaceLegacyReviews",
                principalColumns: new[] { "Id", "WorkspaceId", "UserId" },
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Reviewed legacy roots have no synthetic live run. Remove only their
            // access metadata before restoring the previous live-only relationship.
            migrationBuilder.Sql("""
                EXEC(N'DELETE g FROM [WorkspaceContentGrants] g JOIN [WorkspaceCollectionItems] i
                    ON i.WorkspaceId=g.WorkspaceId AND i.RunId=g.AdmissionRunId AND i.ContentId=g.ContentId WHERE i.LegacyReviewId IS NOT NULL;
                    DELETE FROM [WorkspaceCollectionItems] WHERE LegacyReviewId IS NOT NULL;');
                """);
            migrationBuilder.DropForeignKey(
                name: "FK_WorkspaceCollectionItems_LiveResearchRuns_LiveRunId_OwnerKey",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropForeignKey(
                name: "FK_WorkspaceCollectionItems_WorkspaceLegacyReviews_LegacyReviewId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropTable(
                name: "WorkspaceLegacyReviews");

            migrationBuilder.DropIndex(
                name: "IX_WorkspaceCollectionItems_LegacyReviewId_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropIndex(
                name: "IX_WorkspaceCollectionItems_LiveRunId_OwnerKey",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropCheckConstraint(
                name: "CK_WorkspaceCollectionItems_Origin",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropColumn(
                name: "LegacyReviewId",
                table: "WorkspaceCollectionItems");

            migrationBuilder.DropColumn(
                name: "LiveRunId",
                table: "WorkspaceCollectionItems");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_RunId_OwnerKey",
                table: "WorkspaceCollectionItems",
                columns: new[] { "RunId", "OwnerKey" });

            migrationBuilder.AddForeignKey(
                name: "FK_WorkspaceCollectionItems_LiveResearchRuns_RunId_OwnerKey",
                table: "WorkspaceCollectionItems",
                columns: new[] { "RunId", "OwnerKey" },
                principalTable: "LiveResearchRuns",
                principalColumns: new[] { "Id", "OwnerKey" },
                onDelete: ReferentialAction.Restrict);
        }
    }
}
