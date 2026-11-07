using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ResearchRetrievalTrace : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ResearchTraceRow",
                columns: table => new
                {
                    RunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PayloadJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ResearchTraceRow", x => x.RunId);
                    table.ForeignKey(
                        name: "FK_ResearchTraceRow_ResearchAnswerRuns_RunId",
                        column: x => x.RunId,
                        principalTable: "ResearchAnswerRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ResearchTraceRow");
        }
    }
}
