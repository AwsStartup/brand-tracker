using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ScheduledObservations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Blocked",
                table: "CollectionChecks",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Continued",
                table: "CollectionChecks",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Monitored",
                table: "CollectionChecks",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "RefreshQueued",
                table: "CollectionChecks",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Retried",
                table: "CollectionChecks",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "ScheduledPost",
                columns: table => new
                {
                    ScheduleId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ExternalId = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false, collation: "Latin1_General_100_BIN2"),
                    LastRunId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    NextDueUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Continuations = table.Column<int>(type: "int", nullable: false),
                    Retries = table.Column<int>(type: "int", nullable: false),
                    StopReason = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ScheduledPost", x => new { x.ScheduleId, x.ExternalId });
                    table.ForeignKey(
                        name: "FK_ScheduledPost_CollectionSchedules_ScheduleId",
                        column: x => x.ScheduleId,
                        principalTable: "CollectionSchedules",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ScheduledPost_ScheduleId_NextDueUtc",
                table: "ScheduledPost",
                columns: new[] { "ScheduleId", "NextDueUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ScheduledPost");

            migrationBuilder.DropColumn(
                name: "Blocked",
                table: "CollectionChecks");

            migrationBuilder.DropColumn(
                name: "Continued",
                table: "CollectionChecks");

            migrationBuilder.DropColumn(
                name: "Monitored",
                table: "CollectionChecks");

            migrationBuilder.DropColumn(
                name: "RefreshQueued",
                table: "CollectionChecks");

            migrationBuilder.DropColumn(
                name: "Retried",
                table: "CollectionChecks");
        }
    }
}
