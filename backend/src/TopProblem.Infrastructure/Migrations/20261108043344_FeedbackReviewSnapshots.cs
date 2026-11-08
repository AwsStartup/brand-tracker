using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class FeedbackReviewSnapshots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "FeedbackAnnotations",
                columns: table => new
                {
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PostId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    SourceRevision = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    Decision = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Relevance = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Sentiment = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Intent = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Aspect = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    TagsJson = table.Column<string>(type: "nvarchar(2400)", maxLength: 2400, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FeedbackAnnotations", x => new { x.WorkspaceId, x.BrandId, x.ContentId });
                    table.ForeignKey(
                        name: "FK_FeedbackAnnotations_Contents_ContentId",
                        column: x => x.ContentId,
                        principalTable: "Contents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_FeedbackAnnotations_CrmBrands_BrandId_UserId",
                        columns: x => new { x.BrandId, x.UserId },
                        principalTable: "CrmBrands",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FeedbackAnnotations_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "FeedbackReviewReceipts",
                columns: table => new
                {
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OperationKey = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                    RequestHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ResultJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FeedbackReviewReceipts", x => new { x.WorkspaceId, x.UserId, x.OperationKey });
                    table.ForeignKey(
                        name: "FK_FeedbackReviewReceipts_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "FeedbackReviewSnapshots",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandRevision = table.Column<int>(type: "int", nullable: false),
                    BrandName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    PostId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    ActorStampHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PolicyHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Fingerprint = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ItemsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    AnnotationHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExpiresUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FeedbackReviewSnapshots", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FeedbackReviewSnapshots_CrmBrands_BrandId_UserId",
                        columns: x => new { x.BrandId, x.UserId },
                        principalTable: "CrmBrands",
                        principalColumns: new[] { "Id", "UserId" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FeedbackReviewSnapshots_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_FeedbackAnnotations_BrandId_UserId",
                table: "FeedbackAnnotations",
                columns: new[] { "BrandId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_FeedbackAnnotations_ContentId",
                table: "FeedbackAnnotations",
                column: "ContentId");

            migrationBuilder.CreateIndex(
                name: "IX_FeedbackAnnotations_WorkspaceId_BrandId_PostId",
                table: "FeedbackAnnotations",
                columns: new[] { "WorkspaceId", "BrandId", "PostId" });

            migrationBuilder.CreateIndex(
                name: "IX_FeedbackAnnotations_WorkspaceId_UserId",
                table: "FeedbackAnnotations",
                columns: new[] { "WorkspaceId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_FeedbackReviewSnapshots_BrandId_UserId",
                table: "FeedbackReviewSnapshots",
                columns: new[] { "BrandId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_FeedbackReviewSnapshots_ExpiresUtc",
                table: "FeedbackReviewSnapshots",
                column: "ExpiresUtc");

            migrationBuilder.CreateIndex(
                name: "IX_FeedbackReviewSnapshots_WorkspaceId_UserId",
                table: "FeedbackReviewSnapshots",
                columns: new[] { "WorkspaceId", "UserId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "FeedbackAnnotations");

            migrationBuilder.DropTable(
                name: "FeedbackReviewReceipts");

            migrationBuilder.DropTable(
                name: "FeedbackReviewSnapshots");
        }
    }
}
