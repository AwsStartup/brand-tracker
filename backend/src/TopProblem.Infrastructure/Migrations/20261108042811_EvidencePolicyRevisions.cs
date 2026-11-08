using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class EvidencePolicyRevisions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SystemConfigRevisions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    SchemaVersion = table.Column<int>(type: "int", nullable: false),
                    ValuesJson = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    Hash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    State = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    ActorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RestoredFrom = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SystemConfigRevisions", x => x.Id);
                    table.UniqueConstraint("AK_SystemConfigRevisions_Kind_Revision", x => new { x.Kind, x.Revision });
                    table.ForeignKey(
                        name: "FK_SystemConfigRevisions_BusinessUsers_ActorId",
                        column: x => x.ActorId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "SystemConfigPointers",
                columns: table => new
                {
                    Kind = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SystemConfigPointers", x => x.Kind);
                    table.ForeignKey(
                        name: "FK_SystemConfigPointers_SystemConfigRevisions_Kind_Revision",
                        columns: x => new { x.Kind, x.Revision },
                        principalTable: "SystemConfigRevisions",
                        principalColumns: new[] { "Kind", "Revision" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SystemConfigPointers_Kind_Revision",
                table: "SystemConfigPointers",
                columns: new[] { "Kind", "Revision" });

            migrationBuilder.CreateIndex(
                name: "IX_SystemConfigRevisions_ActorId",
                table: "SystemConfigRevisions",
                column: "ActorId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SystemConfigPointers");

            migrationBuilder.DropTable(
                name: "SystemConfigRevisions");
        }
    }
}
