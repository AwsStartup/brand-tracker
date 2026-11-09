using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class DurableCrawlRecovery : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ExecutionLeaseUntilUtc",
                table: "CrawlRuns",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ExecutionToken",
                table: "CrawlRuns",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "NextAttemptUtc",
                table: "CrawlRuns",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RecoveryAttempts",
                table: "CrawlRuns",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "RecoveryDeadlineUtc",
                table: "CrawlRuns",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RecoveryReason",
                table: "CrawlRuns",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_CrawlRuns_State_NextAttemptUtc_ExecutionLeaseUntilUtc",
                table: "CrawlRuns",
                columns: new[] { "State", "NextAttemptUtc", "ExecutionLeaseUntilUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_CrawlRuns_State_NextAttemptUtc_ExecutionLeaseUntilUtc",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "ExecutionLeaseUntilUtc",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "ExecutionToken",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "NextAttemptUtc",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "RecoveryAttempts",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "RecoveryDeadlineUtc",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "RecoveryReason",
                table: "CrawlRuns");
        }
    }
}
