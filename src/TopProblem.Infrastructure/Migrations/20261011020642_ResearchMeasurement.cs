using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ResearchMeasurement : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ResearchCostSnapshot",
                columns: table => new
                {
                    RunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Provider = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Model = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    ModelRevision = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    RateVersion = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    RateEffectiveUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    InputVndPerMillion = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: true),
                    OutputVndPerMillion = table.Column<decimal>(type: "decimal(18,4)", precision: 18, scale: 4, nullable: true),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ResearchCostSnapshot", x => x.RunId);
                    table.ForeignKey(
                        name: "FK_ResearchCostSnapshot_ResearchAnswerRuns_RunId",
                        column: x => x.RunId,
                        principalTable: "ResearchAnswerRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ResearchFeedback",
                columns: table => new
                {
                    RunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Rating = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ResearchFeedback", x => x.RunId);
                    table.ForeignKey(
                        name: "FK_ResearchFeedback_BusinessUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ResearchFeedback_ResearchAnswerRuns_RunId",
                        column: x => x.RunId,
                        principalTable: "ResearchAnswerRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ResearchFeedback_UpdatedUtc",
                table: "ResearchFeedback",
                column: "UpdatedUtc");

            migrationBuilder.CreateIndex(
                name: "IX_ResearchFeedback_UserId",
                table: "ResearchFeedback",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ResearchCostSnapshot");

            migrationBuilder.DropTable(
                name: "ResearchFeedback");
        }
    }
}
