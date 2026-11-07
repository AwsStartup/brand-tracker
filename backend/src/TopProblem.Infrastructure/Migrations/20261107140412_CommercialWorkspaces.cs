using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CommercialWorkspaces : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "WorkspaceId",
                table: "CrmBrands",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Workspaces",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OwnerUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Workspaces", x => x.Id);
                    table.UniqueConstraint("AK_Workspaces_Id_OwnerUserId", x => new { x.Id, x.OwnerUserId });
                    table.CheckConstraint("CK_Workspaces_Values", "LEN(LTRIM(RTRIM([Name])))>0 AND [Revision]>0");
                    table.ForeignKey(
                        name: "FK_Workspaces_BusinessUsers_OwnerUserId",
                        column: x => x.OwnerUserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WorkspaceMemberships",
                columns: table => new
                {
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Role = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceMemberships", x => new { x.WorkspaceId, x.UserId });
                    table.CheckConstraint("CK_WorkspaceMemberships_Role", "[Role] IN ('Owner','Analyst','Responder','Viewer')");
                    table.CheckConstraint("CK_WorkspaceMemberships_Status", "[Status] IN ('Active','Suspended','Revoked') AND [Revision]>0");
                    table.ForeignKey(
                        name: "FK_WorkspaceMemberships_BusinessUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkspaceMemberships_Workspaces_WorkspaceId",
                        column: x => x.WorkspaceId,
                        principalTable: "Workspaces",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            // Dynamic SQL also keeps an idempotent deployment script valid when this
            // migration is already applied and SQL Server binds the conditional batches.
            migrationBuilder.Sql("""
                EXEC(N'
                INSERT INTO [Workspaces] ([Id],[OwnerUserId],[Name],[Revision],[CreatedUtc],[UpdatedUtc])
                SELECT NEWID(),[Id],LEFT(COALESCE(NULLIF(LTRIM(RTRIM([Name])),N''''),N''BrandTracker''),120),1,[CreatedUtc],SYSUTCDATETIME()
                FROM [BusinessUsers];
                INSERT INTO [WorkspaceMemberships] ([WorkspaceId],[UserId],[Role],[Status],[Revision],[CreatedUtc],[UpdatedUtc])
                SELECT [Id],[OwnerUserId],N''Owner'',N''Active'',1,[CreatedUtc],[UpdatedUtc] FROM [Workspaces];
                UPDATE b SET [WorkspaceId]=w.[Id] FROM [CrmBrands] b JOIN [Workspaces] w ON w.[OwnerUserId]=b.[UserId];
                IF EXISTS(SELECT 1 FROM [CrmBrands] WHERE [WorkspaceId] IS NULL)
                    THROW 51002,''Workspace backfill left unassigned brands'',1;
                IF (SELECT COUNT_BIG(*) FROM [BusinessUsers])<>(SELECT COUNT_BIG(*) FROM [Workspaces])
                    THROW 51002,''Workspace backfill account count mismatch'',1;
                INSERT INTO [BusinessAudit] ([ActorId],[Action],[Target],[Note],[CreatedUtc])
                SELECT NULL,N''WorkspaceBackfilled'',CONVERT(nvarchar(36),[Id]),N''20261107140412_CommercialWorkspaces'',SYSUTCDATETIME() FROM [Workspaces];
                ');
                """);

            migrationBuilder.AlterColumn<Guid>(
                name: "WorkspaceId", table: "CrmBrands", type: "uniqueidentifier", nullable: false,
                oldClrType: typeof(Guid), oldType: "uniqueidentifier", oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_CrmBrands_WorkspaceId_UserId",
                table: "CrmBrands",
                columns: new[] { "WorkspaceId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceMemberships_UserId_Status",
                table: "WorkspaceMemberships",
                columns: new[] { "UserId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_Workspaces_OwnerUserId",
                table: "Workspaces",
                column: "OwnerUserId",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_CrmBrands_Workspaces_WorkspaceId_UserId",
                table: "CrmBrands",
                columns: new[] { "WorkspaceId", "UserId" },
                principalTable: "Workspaces",
                principalColumns: new[] { "Id", "OwnerUserId" },
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CrmBrands_Workspaces_WorkspaceId_UserId",
                table: "CrmBrands");

            migrationBuilder.DropTable(
                name: "WorkspaceMemberships");

            migrationBuilder.DropTable(
                name: "Workspaces");

            migrationBuilder.DropIndex(
                name: "IX_CrmBrands_WorkspaceId_UserId",
                table: "CrmBrands");

            migrationBuilder.DropColumn(
                name: "WorkspaceId",
                table: "CrmBrands");
        }
    }
}
