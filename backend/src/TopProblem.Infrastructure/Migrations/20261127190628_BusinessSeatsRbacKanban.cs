using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class BusinessSeatsRbacKanban : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_WorkspaceMemberships_Role",
                table: "WorkspaceMemberships");

            migrationBuilder.AddColumn<int>(
                name: "IssueSequence",
                table: "Workspaces",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "BrandScopeMode",
                table: "WorkspaceMemberships",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "All");

            migrationBuilder.AddColumn<Guid>(
                name: "InvitedByUserId",
                table: "WorkspaceMemberships",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PermissionsJson",
                table: "WorkspaceMemberships",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "QuotaCapPerPeriod",
                table: "WorkspaceMemberships",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "AssigneeUserId",
                table: "CrmCases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "IssueKey",
                table: "CrmCases",
                type: "nvarchar(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<Guid>(
                name: "ReporterUserId",
                table: "CrmCases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ActionId",
                table: "CrmActivities",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ActorUserId",
                table: "CrmActivities",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "MentionsJson",
                table: "CrmActivities",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<Guid>(
                name: "AssigneeUserId",
                table: "CrmActions",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Priority",
                table: "CrmActions",
                type: "nvarchar(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "Normal");

            migrationBuilder.AddColumn<int>(
                name: "SortOrder",
                table: "CrmActions",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "ActiveWorkspaceId",
                table: "BusinessUsers",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "WorkspaceId",
                table: "BusinessUsage",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "ExtraSeatPriceVnd",
                table: "BusinessPlans",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.AddColumn<int>(
                name: "IncludedSeats",
                table: "BusinessPlans",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "MaxSeats",
                table: "BusinessPlans",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<string>(
                name: "PlanTier",
                table: "BusinessPlans",
                type: "nvarchar(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "Personal");

            migrationBuilder.AddColumn<string>(
                name: "OrderKind",
                table: "BusinessOrders",
                type: "nvarchar(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "Subscription");

            migrationBuilder.AddColumn<int>(
                name: "SeatsCount",
                table: "BusinessOrders",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<Guid>(
                name: "WorkspaceId",
                table: "BusinessOrders",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "WorkspaceInvites",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CodeHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Role = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    PermissionsJson = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false, defaultValue: ""),
                    BrandScopeMode = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false, defaultValue: "All"),
                    BrandIdsJson = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false, defaultValue: "[]"),
                    QuotaCapPerPeriod = table.Column<int>(type: "int", nullable: true),
                    MaxUses = table.Column<int>(type: "int", nullable: false),
                    UsedCount = table.Column<int>(type: "int", nullable: false),
                    Note = table.Column<string>(type: "nvarchar(240)", maxLength: 240, nullable: false, defaultValue: ""),
                    ExpiresUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RevokedUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceInvites", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WorkspaceInvites_BusinessUsers_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkspaceInvites_Workspaces_WorkspaceId",
                        column: x => x.WorkspaceId,
                        principalTable: "Workspaces",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WorkspaceMemberBrands",
                columns: table => new
                {
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BrandId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceMemberBrands", x => new { x.WorkspaceId, x.UserId, x.BrandId });
                    table.ForeignKey(
                        name: "FK_WorkspaceMemberBrands_BusinessUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkspaceMemberBrands_CrmBrands_BrandId",
                        column: x => x.BrandId,
                        principalTable: "CrmBrands",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkspaceMemberBrands_Workspaces_WorkspaceId",
                        column: x => x.WorkspaceId,
                        principalTable: "Workspaces",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_WorkspaceMemberships_Role",
                table: "WorkspaceMemberships",
                sql: "[Role] IN ('Owner','Manager','Analyst','Responder','Viewer')");

            migrationBuilder.CreateIndex(
                name: "IX_CrmCases_UserId_AssigneeUserId_Stage",
                table: "CrmCases",
                columns: new[] { "UserId", "AssigneeUserId", "Stage" });

            migrationBuilder.CreateIndex(
                name: "IX_CrmActions_UserId_AssigneeUserId_Status_DueDate",
                table: "CrmActions",
                columns: new[] { "UserId", "AssigneeUserId", "Status", "DueDate" });

            migrationBuilder.CreateIndex(
                name: "IX_BusinessUsage_WorkspaceId_PeriodStartUtc_OrderId",
                table: "BusinessUsage",
                columns: new[] { "WorkspaceId", "PeriodStartUtc", "OrderId" });

            migrationBuilder.CreateIndex(
                name: "IX_BusinessOrders_WorkspaceId_State_EndsUtc",
                table: "BusinessOrders",
                columns: new[] { "WorkspaceId", "State", "EndsUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceInvites_CodeHash",
                table: "WorkspaceInvites",
                column: "CodeHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceInvites_CreatedByUserId",
                table: "WorkspaceInvites",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceInvites_WorkspaceId_ExpiresUtc",
                table: "WorkspaceInvites",
                columns: new[] { "WorkspaceId", "ExpiresUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceMemberBrands_BrandId",
                table: "WorkspaceMemberBrands",
                column: "BrandId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceMemberBrands_UserId",
                table: "WorkspaceMemberBrands",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceMemberBrands_WorkspaceId_BrandId",
                table: "WorkspaceMemberBrands",
                columns: new[] { "WorkspaceId", "BrandId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WorkspaceInvites");

            migrationBuilder.DropTable(
                name: "WorkspaceMemberBrands");

            migrationBuilder.DropCheckConstraint(
                name: "CK_WorkspaceMemberships_Role",
                table: "WorkspaceMemberships");

            migrationBuilder.DropIndex(
                name: "IX_CrmCases_UserId_AssigneeUserId_Stage",
                table: "CrmCases");

            migrationBuilder.DropIndex(
                name: "IX_CrmActions_UserId_AssigneeUserId_Status_DueDate",
                table: "CrmActions");

            migrationBuilder.DropIndex(
                name: "IX_BusinessUsage_WorkspaceId_PeriodStartUtc_OrderId",
                table: "BusinessUsage");

            migrationBuilder.DropIndex(
                name: "IX_BusinessOrders_WorkspaceId_State_EndsUtc",
                table: "BusinessOrders");

            migrationBuilder.DropColumn(
                name: "IssueSequence",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "BrandScopeMode",
                table: "WorkspaceMemberships");

            migrationBuilder.DropColumn(
                name: "InvitedByUserId",
                table: "WorkspaceMemberships");

            migrationBuilder.DropColumn(
                name: "PermissionsJson",
                table: "WorkspaceMemberships");

            migrationBuilder.DropColumn(
                name: "QuotaCapPerPeriod",
                table: "WorkspaceMemberships");

            migrationBuilder.DropColumn(
                name: "AssigneeUserId",
                table: "CrmCases");

            migrationBuilder.DropColumn(
                name: "IssueKey",
                table: "CrmCases");

            migrationBuilder.DropColumn(
                name: "ReporterUserId",
                table: "CrmCases");

            migrationBuilder.DropColumn(
                name: "ActionId",
                table: "CrmActivities");

            migrationBuilder.DropColumn(
                name: "ActorUserId",
                table: "CrmActivities");

            migrationBuilder.DropColumn(
                name: "MentionsJson",
                table: "CrmActivities");

            migrationBuilder.DropColumn(
                name: "AssigneeUserId",
                table: "CrmActions");

            migrationBuilder.DropColumn(
                name: "Priority",
                table: "CrmActions");

            migrationBuilder.DropColumn(
                name: "SortOrder",
                table: "CrmActions");

            migrationBuilder.DropColumn(
                name: "ActiveWorkspaceId",
                table: "BusinessUsers");

            migrationBuilder.DropColumn(
                name: "WorkspaceId",
                table: "BusinessUsage");

            migrationBuilder.DropColumn(
                name: "ExtraSeatPriceVnd",
                table: "BusinessPlans");

            migrationBuilder.DropColumn(
                name: "IncludedSeats",
                table: "BusinessPlans");

            migrationBuilder.DropColumn(
                name: "MaxSeats",
                table: "BusinessPlans");

            migrationBuilder.DropColumn(
                name: "PlanTier",
                table: "BusinessPlans");

            migrationBuilder.DropColumn(
                name: "OrderKind",
                table: "BusinessOrders");

            migrationBuilder.DropColumn(
                name: "SeatsCount",
                table: "BusinessOrders");

            migrationBuilder.DropColumn(
                name: "WorkspaceId",
                table: "BusinessOrders");

            migrationBuilder.AddCheckConstraint(
                name: "CK_WorkspaceMemberships_Role",
                table: "WorkspaceMemberships",
                sql: "[Role] IN ('Owner','Analyst','Responder','Viewer')");
        }
    }
}
