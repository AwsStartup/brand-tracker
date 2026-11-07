using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class MultiSourceConversations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CursorJson",
                table: "CrawlRuns",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Source",
                table: "CrawlRuns",
                type: "nvarchar(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "reddit");

            migrationBuilder.AddColumn<DateTime>(
                name: "SourceObservedUtc",
                table: "Contents",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CursorJson",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "Source",
                table: "CrawlRuns");

            migrationBuilder.DropColumn(
                name: "SourceObservedUtc",
                table: "Contents");
        }
    }
}
