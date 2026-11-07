using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TopicFollows : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TopicFollow",
                columns: table => new
                {
                    TopicId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanJson = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    TopicRevision = table.Column<int>(type: "int", nullable: false),
                    DraftRevision = table.Column<int>(type: "int", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    Enabled = table.Column<bool>(type: "bit", nullable: false),
                    EmailEnabled = table.Column<bool>(type: "bit", nullable: false),
                    EmailEnabledUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    NextRunUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TopicFollow", x => x.TopicId);
                    table.ForeignKey(
                        name: "FK_TopicFollow_ResearchTopic_TopicId",
                        column: x => x.TopicId,
                        principalTable: "ResearchTopic",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "TopicFollowCycle",
                columns: table => new
                {
                    RunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TopicId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CompletedUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ReadUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PlannedCredits = table.Column<int>(type: "int", nullable: false),
                    State = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    NewPosts = table.Column<int>(type: "int", nullable: false),
                    ChangedPosts = table.Column<int>(type: "int", nullable: false),
                    PostIdsJson = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TopicFollowCycle", x => x.RunId);
                    table.ForeignKey(
                        name: "FK_TopicFollowCycle_LiveResearchRuns_RunId",
                        column: x => x.RunId,
                        principalTable: "LiveResearchRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TopicFollowCycle_TopicFollow_TopicId",
                        column: x => x.TopicId,
                        principalTable: "TopicFollow",
                        principalColumn: "TopicId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "TopicFollowObservation",
                columns: table => new
                {
                    TopicId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PostId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Fingerprint = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TopicFollowObservation", x => new { x.TopicId, x.PostId });
                    table.ForeignKey(
                        name: "FK_TopicFollowObservation_TopicFollow_TopicId",
                        column: x => x.TopicId,
                        principalTable: "TopicFollow",
                        principalColumn: "TopicId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TopicFollow_Enabled_NextRunUtc",
                table: "TopicFollow",
                columns: new[] { "Enabled", "NextRunUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_TopicFollowCycle_CompletedUtc_CreatedUtc",
                table: "TopicFollowCycle",
                columns: new[] { "CompletedUtc", "CreatedUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_TopicFollowCycle_TopicId_CreatedUtc",
                table: "TopicFollowCycle",
                columns: new[] { "TopicId", "CreatedUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TopicFollowCycle");

            migrationBuilder.DropTable(
                name: "TopicFollowObservation");

            migrationBuilder.DropTable(
                name: "TopicFollow");
        }
    }
}
