using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BrandTracker.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class RedditThreadCollections : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "reddit_runs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    JobId = table.Column<Guid>(type: "uuid", nullable: false),
                    Url = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    PostId = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    StopReason = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    Limits = table.Column<string>(type: "jsonb", nullable: false),
                    Checkpoint = table.Column<string>(type: "jsonb", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_reddit_runs", x => new { x.TenantId, x.BrandId, x.Id });
                    table.ForeignKey(
                        name: "FK_reddit_runs_jobs_JobId_TenantId_BrandId",
                        columns: x => new { x.JobId, x.TenantId, x.BrandId },
                        principalTable: "jobs",
                        principalColumns: new[] { "Id", "TenantId", "BrandId" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "reddit_documents",
                columns: table => new
                {
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    RunId = table.Column<Guid>(type: "uuid", nullable: false),
                    ExternalId = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    RootPostId = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    ParentExternalId = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    Kind = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Origin = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Document = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_reddit_documents", x => new { x.TenantId, x.BrandId, x.RunId, x.ExternalId });
                    table.ForeignKey(
                        name: "FK_reddit_documents_reddit_runs_TenantId_BrandId_RunId",
                        columns: x => new { x.TenantId, x.BrandId, x.RunId },
                        principalTable: "reddit_runs",
                        principalColumns: new[] { "TenantId", "BrandId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_reddit_documents_TenantId_BrandId_RootPostId",
                table: "reddit_documents",
                columns: new[] { "TenantId", "BrandId", "RootPostId" });

            migrationBuilder.CreateIndex(
                name: "IX_reddit_runs_JobId",
                table: "reddit_runs",
                column: "JobId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_reddit_runs_JobId_TenantId_BrandId",
                table: "reddit_runs",
                columns: new[] { "JobId", "TenantId", "BrandId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_reddit_runs_TenantId_BrandId_CreatedAt",
                table: "reddit_runs",
                columns: new[] { "TenantId", "BrandId", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "reddit_documents");

            migrationBuilder.DropTable(
                name: "reddit_runs");
        }
    }
}
