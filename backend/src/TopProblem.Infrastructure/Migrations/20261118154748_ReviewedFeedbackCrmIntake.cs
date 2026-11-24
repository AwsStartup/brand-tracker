using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ReviewedFeedbackCrmIntake : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CrmIntakes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequestHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PreviewHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    AddedEvidence = table.Column<int>(type: "int", nullable: false),
                    RefreshedEvidence = table.Column<int>(type: "int", nullable: false),
                    ActionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CrmIntakes", x => x.Id);
                    table.UniqueConstraint("AK_CrmIntakes_Id_UserId", x => new { x.Id, x.UserId });
                    table.ForeignKey(
                        name: "FK_CrmIntakes_CrmBrands_BrandId_UserId",
                        columns: x => new { x.BrandId, x.UserId },
                        principalTable: "CrmBrands",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CrmIntakes_CrmCases_CaseId_UserId",
                        columns: x => new { x.CaseId, x.UserId },
                        principalTable: "CrmCases",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CrmIntakes_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CrmEvidenceSources",
                columns: table => new
                {
                    EvidenceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    IntakeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    PostId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    ContentVersion = table.Column<int>(type: "int", nullable: false),
                    SourceRevision = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ReviewRevision = table.Column<int>(type: "int", nullable: false),
                    Field = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    SpanStart = table.Column<int>(type: "int", nullable: false),
                    SpanLength = table.Column<int>(type: "int", nullable: false),
                    DependenciesJson = table.Column<string>(type: "nvarchar(max)", maxLength: 16000, nullable: false),
                    ContextIncomplete = table.Column<bool>(type: "bit", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CrmEvidenceSources", x => x.EvidenceId);
                    table.ForeignKey(
                        name: "FK_CrmEvidenceSources_CrmBrands_BrandId_UserId",
                        columns: x => new { x.BrandId, x.UserId },
                        principalTable: "CrmBrands",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CrmEvidenceSources_CrmCases_CaseId_UserId",
                        columns: x => new { x.CaseId, x.UserId },
                        principalTable: "CrmCases",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CrmEvidenceSources_CrmEvidence_EvidenceId_UserId",
                        columns: x => new { x.EvidenceId, x.UserId },
                        principalTable: "CrmEvidence",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_CrmEvidenceSources_CrmIntakes_IntakeId_UserId",
                        columns: x => new { x.IntakeId, x.UserId },
                        principalTable: "CrmIntakes",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CrmEvidenceSources_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_BrandId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "BrandId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_CaseId_ContentId",
                table: "CrmEvidenceSources",
                columns: new[] { "CaseId", "ContentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_CaseId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "CaseId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_EvidenceId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "EvidenceId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_IntakeId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "IntakeId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_UserId_BrandId_ContentId",
                table: "CrmEvidenceSources",
                columns: new[] { "UserId", "BrandId", "ContentId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_WorkspaceId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "WorkspaceId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmIntakes_BrandId_UserId",
                table: "CrmIntakes",
                columns: new[] { "BrandId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmIntakes_CaseId_UserId",
                table: "CrmIntakes",
                columns: new[] { "CaseId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmIntakes_UserId_CreatedUtc",
                table: "CrmIntakes",
                columns: new[] { "UserId", "CreatedUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmIntakes_WorkspaceId_UserId",
                table: "CrmIntakes",
                columns: new[] { "WorkspaceId", "UserId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CrmEvidenceSources");

            migrationBuilder.DropTable(
                name: "CrmIntakes");
        }
    }
}
