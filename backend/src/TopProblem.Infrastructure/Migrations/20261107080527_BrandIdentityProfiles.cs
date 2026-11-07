using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class BrandIdentityProfiles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "BrandIdentityProfiles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DefinitionJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DefinitionHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ReviewedUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BrandIdentityProfiles", x => x.Id);
                    table.UniqueConstraint("AK_BrandIdentityProfiles_Id_UserId", x => new { x.Id, x.UserId });
                    table.CheckConstraint("CK_BrandIdentityProfiles_Json", "ISJSON([DefinitionJson])=1 AND DATALENGTH([DefinitionJson])<=131072");
                    table.ForeignKey(
                        name: "FK_BrandIdentityProfiles_BusinessUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_BrandIdentityProfiles_CrmBrands_Id_UserId",
                        columns: x => new { x.Id, x.UserId },
                        principalTable: "CrmBrands",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "BrandIdentityVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    DefinitionJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DefinitionHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BrandIdentityVersions", x => x.Id);
                    table.UniqueConstraint("AK_BrandIdentityVersions_Id_UserId", x => new { x.Id, x.UserId });
                    table.CheckConstraint("CK_BrandIdentityVersions_Json", "ISJSON([DefinitionJson])=1 AND DATALENGTH([DefinitionJson])<=131072");
                    table.ForeignKey(
                        name: "FK_BrandIdentityVersions_BrandIdentityProfiles_BrandId_UserId",
                        columns: x => new { x.BrandId, x.UserId },
                        principalTable: "BrandIdentityProfiles",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_BrandIdentityVersions_BusinessUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BrandIdentityProfiles_UserId",
                table: "BrandIdentityProfiles",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_BrandIdentityVersions_BrandId_UserId_Revision",
                table: "BrandIdentityVersions",
                columns: new[] { "BrandId", "UserId", "Revision" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BrandIdentityVersions_UserId",
                table: "BrandIdentityVersions",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BrandIdentityVersions");

            migrationBuilder.DropTable(
                name: "BrandIdentityProfiles");
        }
    }
}
