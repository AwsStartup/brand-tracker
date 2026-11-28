using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddContentSentimentAssessments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ContentSentimentAssessment",
                columns: table => new
                {
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    Space = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: false),
                    DependencyHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Language = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Sentiment = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    BinaryPolarity = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    IsPolarized = table.Column<bool>(type: "bit", nullable: false),
                    NegativeScore = table.Column<double>(type: "float", nullable: false),
                    PositiveScore = table.Column<double>(type: "float", nullable: false),
                    NeutralScore = table.Column<double>(type: "float", nullable: false),
                    MaxNegativeScore = table.Column<double>(type: "float", nullable: false),
                    MaxPositiveScore = table.Column<double>(type: "float", nullable: false),
                    Confidence = table.Column<double>(type: "float", nullable: false),
                    PolarityConfidence = table.Column<double>(type: "float", nullable: false),
                    ClauseMixed = table.Column<bool>(type: "bit", nullable: false),
                    NeedsReview = table.Column<bool>(type: "bit", nullable: false),
                    AssessedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ContentSentimentAssessment", x => new { x.ContentId, x.Space });
                    table.ForeignKey(
                        name: "FK_ContentSentimentAssessment_Contents_ContentId",
                        column: x => x.ContentId,
                        principalTable: "Contents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ContentSentimentAssessment_Space_Sentiment",
                table: "ContentSentimentAssessment",
                columns: new[] { "Space", "Sentiment" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ContentSentimentAssessment");
        }
    }
}
