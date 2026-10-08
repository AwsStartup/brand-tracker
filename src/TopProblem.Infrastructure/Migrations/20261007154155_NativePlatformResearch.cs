using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class NativePlatformResearch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "LiveResearchRuns",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OwnerKey = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Admin = table.Column<bool>(type: "bit", nullable: false),
                    RequestKey = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                    RequestHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    RequestJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ProgressJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PostIdsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    State = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    ErrorCode = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    UsageId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    AnswerRunId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CancelRequested = table.Column<bool>(type: "bit", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExpiresUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LiveResearchRuns", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LiveResearchRuns_OwnerKey_RequestKey",
                table: "LiveResearchRuns",
                columns: new[] { "OwnerKey", "RequestKey" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LiveResearchRuns_State_CreatedUtc",
                table: "LiveResearchRuns",
                columns: new[] { "State", "CreatedUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LiveResearchRuns");
        }
    }
}
