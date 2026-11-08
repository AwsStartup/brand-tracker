using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class OwnedAnalysisWorkspaceScopes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WorkspaceAnalysisScopes",
                columns: table => new
                {
                    AnalysisRunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ActorStampHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceAnalysisScopes", x => x.AnalysisRunId);
                    table.ForeignKey(
                        name: "FK_WorkspaceAnalysisScopes_AnalysisRuns_AnalysisRunId",
                        column: x => x.AnalysisRunId,
                        principalTable: "AnalysisRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_WorkspaceAnalysisScopes_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceAnalysisScopes_WorkspaceId_UserId",
                table: "WorkspaceAnalysisScopes",
                columns: new[] { "WorkspaceId", "UserId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Removing only the scope would turn private results into legacy shared results.
            // Retire these derived analyses and related caches, preserving canonical content and unowned runs.
            migrationBuilder.Sql("DELETE FROM ExtractionCache WHERE PostId IN (SELECT r.PostId FROM AnalysisRuns r JOIN WorkspaceAnalysisScopes s ON s.AnalysisRunId=r.Id); DELETE r FROM AnalysisRuns r JOIN WorkspaceAnalysisScopes s ON s.AnalysisRunId=r.Id;");
            migrationBuilder.DropTable(
                name: "WorkspaceAnalysisScopes");
        }
    }
}
