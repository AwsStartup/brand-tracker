using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ThreadIntelligence : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AnalysisRuns",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PostId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    IdempotencyKey = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                    RequestHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ContextHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    State = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    Provider = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Model = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    EmbeddingSpace = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: false),
                    PipelineVersion = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    MaxUnits = table.Column<int>(type: "int", nullable: false),
                    Observed = table.Column<int>(type: "int", nullable: false),
                    Eligible = table.Column<int>(type: "int", nullable: false),
                    Selected = table.Column<int>(type: "int", nullable: false),
                    Processed = table.Column<int>(type: "int", nullable: false),
                    Rejected = table.Column<int>(type: "int", nullable: false),
                    ProviderCalls = table.Column<int>(type: "int", nullable: false),
                    EmbeddingCalls = table.Column<int>(type: "int", nullable: false),
                    InputTokens = table.Column<long>(type: "bigint", nullable: false),
                    OutputTokens = table.Column<long>(type: "bigint", nullable: false),
                    UsageIncomplete = table.Column<bool>(type: "bit", nullable: false),
                    CancelRequested = table.Column<bool>(type: "bit", nullable: false),
                    ErrorCode = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    LeaseUntilUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AnalysisRuns", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AnalysisUnits",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AnchorId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    ContextHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    DependenciesJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ContextIncomplete = table.Column<bool>(type: "bit", nullable: false),
                    State = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    ErrorCode = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AnalysisUnits", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AnalysisUnits_AnalysisRuns_RunId",
                        column: x => x.RunId,
                        principalTable: "AnalysisRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ProblemMentions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Pain = table.Column<string>(type: "nvarchar(700)", maxLength: 700, nullable: false),
                    Category = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Industry = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: true),
                    Audience = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    Job = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Stance = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Sentiment = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    SelfReported = table.Column<bool>(type: "bit", nullable: true),
                    ClaimsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    EvidenceJson = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProblemMentions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ProblemMentions_AnalysisUnits_UnitId",
                        column: x => x.UnitId,
                        principalTable: "AnalysisUnits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MentionEmbeddings",
                columns: table => new
                {
                    MentionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Space = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: false),
                    Dimensions = table.Column<int>(type: "int", nullable: false),
                    Vector = table.Column<byte[]>(type: "varbinary(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MentionEmbeddings", x => x.MentionId);
                    table.ForeignKey(
                        name: "FK_MentionEmbeddings_ProblemMentions_MentionId",
                        column: x => x.MentionId,
                        principalTable: "ProblemMentions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisRuns_IdempotencyKey",
                table: "AnalysisRuns",
                column: "IdempotencyKey",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisRuns_PostId_CreatedUtc",
                table: "AnalysisRuns",
                columns: new[] { "PostId", "CreatedUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisRuns_State_LeaseUntilUtc",
                table: "AnalysisRuns",
                columns: new[] { "State", "LeaseUntilUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisUnits_RunId_AnchorId",
                table: "AnalysisUnits",
                columns: new[] { "RunId", "AnchorId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentionEmbeddings_Space",
                table: "MentionEmbeddings",
                column: "Space");

            migrationBuilder.CreateIndex(
                name: "IX_ProblemMentions_UnitId",
                table: "ProblemMentions",
                column: "UnitId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MentionEmbeddings");

            migrationBuilder.DropTable(
                name: "ProblemMentions");

            migrationBuilder.DropTable(
                name: "AnalysisUnits");

            migrationBuilder.DropTable(
                name: "AnalysisRuns");
        }
    }
}
