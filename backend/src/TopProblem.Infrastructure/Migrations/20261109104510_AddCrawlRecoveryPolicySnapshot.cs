using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddCrawlRecoveryPolicySnapshot : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "RecoveryMaxAttempts",
                table: "CrawlRuns",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RecoveryPolicyRevision",
                table: "CrawlRuns",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RecoveryWindowMinutes",
                table: "CrawlRuns",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "RecoveryMaxAttempts",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "RecoveryPolicyRevision",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "RecoveryWindowMinutes",
                table: "CrawlRuns");
        }
    }
}
