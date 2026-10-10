using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ResearchHistoryReuse : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CachedFromId",
                table: "ResearchAnswerRuns",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CorpusHash",
                table: "ResearchAnswerRuns",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "QuestionJson",
                table: "ResearchAnswerRuns",
                type: "nvarchar(max)",
                maxLength: 16000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_ResearchAnswerRuns_OwnerKey_RequestHash_CreatedUtc",
                table: "ResearchAnswerRuns",
                columns: new[] { "OwnerKey", "RequestHash", "CreatedUtc" });

            // Preserve question labels for existing successful receipts. No source content is removed.
            migrationBuilder.Sql("""
                UPDATE ResearchAnswerRuns SET QuestionJson=COALESCE(JSON_QUERY(AnswerJson,'$.plan.scope'),'{}')
                WHERE ISJSON(AnswerJson)=1;
                UPDATE ResearchAnswerRuns SET QuestionJson='{}' WHERE QuestionJson='';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_ResearchAnswerRuns_OwnerKey_RequestHash_CreatedUtc",
                table: "ResearchAnswerRuns");

            migrationBuilder.DropColumn(
                name: "CachedFromId",
                table: "ResearchAnswerRuns");

            migrationBuilder.DropColumn(
                name: "CorpusHash",
                table: "ResearchAnswerRuns");

            migrationBuilder.DropColumn(
                name: "QuestionJson",
                table: "ResearchAnswerRuns");
        }
    }
}
