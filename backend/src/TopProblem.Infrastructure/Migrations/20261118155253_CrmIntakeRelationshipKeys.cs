using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CrmIntakeRelationshipKeys : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CrmEvidenceSources_CrmEvidence_EvidenceId_UserId",
                table: "CrmEvidenceSources");

            migrationBuilder.DropForeignKey(
                name: "FK_CrmEvidenceSources_CrmIntakes_IntakeId_UserId",
                table: "CrmEvidenceSources");

            migrationBuilder.DropIndex(
                name: "IX_CrmEvidenceSources_EvidenceId_UserId",
                table: "CrmEvidenceSources");

            migrationBuilder.DropIndex(
                name: "IX_CrmEvidenceSources_IntakeId_UserId",
                table: "CrmEvidenceSources");

            migrationBuilder.AddUniqueConstraint(
                name: "AK_CrmIntakes_Id_UserId_WorkspaceId_BrandId_CaseId",
                table: "CrmIntakes",
                columns: new[] { "Id", "UserId", "WorkspaceId", "BrandId", "CaseId" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_CrmEvidence_Id_CaseId_UserId",
                table: "CrmEvidence",
                columns: new[] { "Id", "CaseId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_EvidenceId_CaseId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "EvidenceId", "CaseId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_IntakeId_UserId_WorkspaceId_BrandId_CaseId",
                table: "CrmEvidenceSources",
                columns: new[] { "IntakeId", "UserId", "WorkspaceId", "BrandId", "CaseId" });

            migrationBuilder.AddForeignKey(
                name: "FK_CrmEvidenceSources_CrmEvidence_EvidenceId_CaseId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "EvidenceId", "CaseId", "UserId" },
                principalTable: "CrmEvidence",
                principalColumns: new[] { "Id", "CaseId", "UserId" },
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_CrmEvidenceSources_CrmIntakes_IntakeId_UserId_WorkspaceId_BrandId_CaseId",
                table: "CrmEvidenceSources",
                columns: new[] { "IntakeId", "UserId", "WorkspaceId", "BrandId", "CaseId" },
                principalTable: "CrmIntakes",
                principalColumns: new[] { "Id", "UserId", "WorkspaceId", "BrandId", "CaseId" },
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CrmEvidenceSources_CrmEvidence_EvidenceId_CaseId_UserId",
                table: "CrmEvidenceSources");

            migrationBuilder.DropForeignKey(
                name: "FK_CrmEvidenceSources_CrmIntakes_IntakeId_UserId_WorkspaceId_BrandId_CaseId",
                table: "CrmEvidenceSources");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_CrmIntakes_Id_UserId_WorkspaceId_BrandId_CaseId",
                table: "CrmIntakes");

            migrationBuilder.DropIndex(
                name: "IX_CrmEvidenceSources_EvidenceId_CaseId_UserId",
                table: "CrmEvidenceSources");

            migrationBuilder.DropIndex(
                name: "IX_CrmEvidenceSources_IntakeId_UserId_WorkspaceId_BrandId_CaseId",
                table: "CrmEvidenceSources");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_CrmEvidence_Id_CaseId_UserId",
                table: "CrmEvidence");

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_EvidenceId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "EvidenceId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CrmEvidenceSources_IntakeId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "IntakeId", "UserId" });

            migrationBuilder.AddForeignKey(
                name: "FK_CrmEvidenceSources_CrmEvidence_EvidenceId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "EvidenceId", "UserId" },
                principalTable: "CrmEvidence",
                principalColumns: new[] { "Id", "UserId" },
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_CrmEvidenceSources_CrmIntakes_IntakeId_UserId",
                table: "CrmEvidenceSources",
                columns: new[] { "IntakeId", "UserId" },
                principalTable: "CrmIntakes",
                principalColumns: new[] { "Id", "UserId" },
                onDelete: ReferentialAction.Restrict);
        }
    }
}
