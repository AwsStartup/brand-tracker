using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BrandTracker.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialJobs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "jobs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    IdempotencyKey = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Payload = table.Column<string>(type: "jsonb", nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Attempts = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    NextAttemptAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LeaseToken = table.Column<Guid>(type: "uuid", nullable: true),
                    LeaseExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    ErrorCode = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_jobs", x => x.Id);
                    table.UniqueConstraint("AK_jobs_Id_TenantId_BrandId", x => new { x.Id, x.TenantId, x.BrandId });
                });

            migrationBuilder.CreateTable(
                name: "job_receipts",
                columns: table => new
                {
                    JobId = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    Result = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_receipts", x => x.JobId);
                    table.ForeignKey(
                        name: "FK_job_receipts_jobs_JobId_TenantId_BrandId",
                        columns: x => new { x.JobId, x.TenantId, x.BrandId },
                        principalTable: "jobs",
                        principalColumns: new[] { "Id", "TenantId", "BrandId" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_job_receipts_JobId_TenantId_BrandId",
                table: "job_receipts",
                columns: new[] { "JobId", "TenantId", "BrandId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_jobs_Status_NextAttemptAt_LeaseExpiresAt",
                table: "jobs",
                columns: new[] { "Status", "NextAttemptAt", "LeaseExpiresAt" });

            migrationBuilder.CreateIndex(
                name: "IX_jobs_TenantId_BrandId_Kind_IdempotencyKey",
                table: "jobs",
                columns: new[] { "TenantId", "BrandId", "Kind", "IdempotencyKey" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "job_receipts");

            migrationBuilder.DropTable(
                name: "jobs");
        }
    }
}
