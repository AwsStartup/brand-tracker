using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class BrandCollectionSnapshots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddUniqueConstraint(
                name: "AK_LiveResearchRuns_Id_OwnerKey",
                table: "LiveResearchRuns",
                columns: new[] { "Id", "OwnerKey" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_BrandIdentityVersions_BrandId_UserId_Revision",
                table: "BrandIdentityVersions",
                columns: new[] { "BrandId", "UserId", "Revision" });

            migrationBuilder.CreateTable(
                name: "BrandCollectionSnapshots",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OwnerKey = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ProfileRevision = table.Column<int>(type: "int", nullable: false),
                    SnapshotJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SnapshotHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BrandCollectionSnapshots", x => x.Id);
                    table.CheckConstraint("CK_BrandCollectionSnapshots_Json", "ISJSON([SnapshotJson])=1 AND DATALENGTH([SnapshotJson])<=262144");
                    table.CheckConstraint("CK_BrandCollectionSnapshots_Owner", "[OwnerKey]=LOWER(REPLACE(CONVERT(nvarchar(36),[UserId]),'-','')) AND [ProfileRevision]>0");
                    table.ForeignKey(
                        name: "FK_BrandCollectionSnapshots_BrandIdentityVersions_BrandId_UserId_ProfileRevision",
                        columns: x => new { x.BrandId, x.UserId, x.ProfileRevision },
                        principalTable: "BrandIdentityVersions",
                        principalColumns: new[] { "BrandId", "UserId", "Revision" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_BrandCollectionSnapshots_LiveResearchRuns_Id_OwnerKey",
                        columns: x => new { x.Id, x.OwnerKey },
                        principalTable: "LiveResearchRuns",
                        principalColumns: new[] { "Id", "OwnerKey" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BrandCollectionSnapshots_BrandId_UserId_ProfileRevision",
                table: "BrandCollectionSnapshots",
                columns: new[] { "BrandId", "UserId", "ProfileRevision" });

            migrationBuilder.CreateIndex(
                name: "IX_BrandCollectionSnapshots_Id_OwnerKey",
                table: "BrandCollectionSnapshots",
                columns: new[] { "Id", "OwnerKey" },
                unique: true);
            migrationBuilder.Sql("""
                CREATE TRIGGER TR_BrandCollectionSnapshots_Immutable ON BrandCollectionSnapshots
                AFTER UPDATE, DELETE AS
                BEGIN
                    SET NOCOUNT ON;
                    IF EXISTS (SELECT 1 FROM deleted)
                        THROW 51002, 'Brand collection snapshots are immutable.', 1;
                END;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BrandCollectionSnapshots");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_LiveResearchRuns_Id_OwnerKey",
                table: "LiveResearchRuns");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_BrandIdentityVersions_BrandId_UserId_Revision",
                table: "BrandIdentityVersions");
        }
    }
}
