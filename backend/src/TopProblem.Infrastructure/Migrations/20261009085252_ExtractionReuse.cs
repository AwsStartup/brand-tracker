using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ExtractionReuse : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Reused",
                table: "AnalysisRuns",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "ExtractionCache",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    AnchorId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    PostId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    ContextHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ProfileHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PayloadJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExtractionCache", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ExtractionCacheDependency",
                columns: table => new
                {
                    CacheId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExtractionCacheDependency", x => new { x.CacheId, x.ContentId });
                    table.ForeignKey(
                        name: "FK_ExtractionCacheDependency_ExtractionCache_CacheId",
                        column: x => x.CacheId,
                        principalTable: "ExtractionCache",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ExtractionCache_PostId",
                table: "ExtractionCache",
                column: "PostId");

            migrationBuilder.CreateIndex(
                name: "IX_ExtractionCacheDependency_ContentId",
                table: "ExtractionCacheDependency",
                column: "ContentId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ExtractionCacheDependency");

            migrationBuilder.DropTable(
                name: "ExtractionCache");

            migrationBuilder.DropColumn(
                name: "Reused",
                table: "AnalysisRuns");
        }
    }
}
