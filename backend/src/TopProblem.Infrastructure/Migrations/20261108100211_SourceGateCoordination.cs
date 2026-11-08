using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class SourceGateCoordination : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SourceGateStates",
                columns: table => new
                {
                    Source = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false, collation: "Latin1_General_100_BIN2"),
                    LeaseToken = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    LeaseUntilUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    NextAllowedUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PauseUntilUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PauseReason = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    LastObservedUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastOutcome = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    ObservedOperations = table.Column<long>(type: "bigint", nullable: false),
                    RateLimitedOperations = table.Column<long>(type: "bigint", nullable: false),
                    DeniedOperations = table.Column<long>(type: "bigint", nullable: false),
                    ChallengeOperations = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SourceGateStates", x => x.Source);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SourceGateStates");
        }
    }
}
