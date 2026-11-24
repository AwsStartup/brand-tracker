using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class WorkspaceContentAccess : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WorkspaceCollectionItems",
                columns: table => new
                {
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OwnerKey = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CrawlRunId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Basis = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    ObservationHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    AdmittedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceCollectionItems", x => new { x.WorkspaceId, x.RunId, x.ContentId });
                    table.CheckConstraint("CK_WorkspaceCollectionItems_Owner", "[OwnerKey]=LOWER(REPLACE(CONVERT(nvarchar(36),[UserId]),'-',''))");
                    table.ForeignKey(
                        name: "FK_WorkspaceCollectionItems_Contents_ContentId",
                        column: x => x.ContentId,
                        principalTable: "Contents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_WorkspaceCollectionItems_CrawlRuns_CrawlRunId",
                        column: x => x.CrawlRunId,
                        principalTable: "CrawlRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkspaceCollectionItems_LiveResearchRuns_RunId_OwnerKey",
                        columns: x => new { x.RunId, x.OwnerKey },
                        principalTable: "LiveResearchRuns",
                        principalColumns: new[] { "Id", "OwnerKey" },
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorkspaceCollectionItems_Workspaces_WorkspaceId_UserId",
                        columns: x => new { x.WorkspaceId, x.UserId },
                        principalTable: "Workspaces",
                        principalColumns: new[] { "Id", "OwnerUserId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WorkspaceContentGrants",
                columns: table => new
                {
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    AdmissionRunId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    RevocationReason = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RevokedUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceContentGrants", x => new { x.WorkspaceId, x.ContentId });
                    table.CheckConstraint("CK_WorkspaceContentGrants_State", "[Revision]>0 AND (([Status]='Active' AND [RevokedUtc] IS NULL) OR ([Status]='Revoked' AND [RevokedUtc] IS NOT NULL))");
                    table.ForeignKey(
                        name: "FK_WorkspaceContentGrants_WorkspaceCollectionItems_WorkspaceId_AdmissionRunId_ContentId",
                        columns: x => new { x.WorkspaceId, x.AdmissionRunId, x.ContentId },
                        principalTable: "WorkspaceCollectionItems",
                        principalColumns: new[] { "WorkspaceId", "RunId", "ContentId" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_ContentId",
                table: "WorkspaceCollectionItems",
                column: "ContentId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_CrawlRunId",
                table: "WorkspaceCollectionItems",
                column: "CrawlRunId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_RunId_OwnerKey",
                table: "WorkspaceCollectionItems",
                columns: new[] { "RunId", "OwnerKey" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceCollectionItems_WorkspaceId_UserId",
                table: "WorkspaceCollectionItems",
                columns: new[] { "WorkspaceId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceContentGrants_WorkspaceId_AdmissionRunId_ContentId",
                table: "WorkspaceContentGrants",
                columns: new[] { "WorkspaceId", "AdmissionRunId", "ContentId" });

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceContentGrants_WorkspaceId_Status_CreatedUtc",
                table: "WorkspaceContentGrants",
                columns: new[] { "WorkspaceId", "Status", "CreatedUtc" });

            // Admit only roots recorded by an account-owned run. Unattributed/system
            // corpus remains stored without a customer grant; never assign it to every user.
            migrationBuilder.Sql("""
                EXEC(N'
                INSERT INTO [WorkspaceCollectionItems] ([WorkspaceId],[RunId],[ContentId],[UserId],[OwnerKey],[CrawlRunId],[Basis],[ObservationHash],[AdmittedUtc])
                SELECT DISTINCT w.Id,r.Id,c.Id,r.UserId,r.OwnerKey,NULL,N''LegacyOwnedRun'',N'''',r.UpdatedUtc
                FROM [LiveResearchRuns] r JOIN [Workspaces] w ON w.OwnerUserId=r.UserId
                -- The ISJSON ARRAY argument requires SQL 2022. On SQL 2019 validate the
                -- document and its first non-JSON-whitespace character separately.
                CROSS APPLY OPENJSON(CASE WHEN ISJSON(r.PostIdsJson)=1 AND
                    LEFT(LTRIM(REPLACE(REPLACE(REPLACE(r.PostIdsJson,CHAR(9),N'' ''),CHAR(10),N'' ''),CHAR(13),N'' '')),1)=N''[''
                    THEN r.PostIdsJson ELSE N''[]'' END) j
                JOIN [Contents] c ON c.Id=j.value COLLATE Latin1_General_100_BIN2
                WHERE r.OwnerKey=LOWER(REPLACE(CONVERT(nvarchar(36),r.UserId),''-'','''')) AND j.type=1 AND c.Kind=N''Post''
                  AND c.Source IN (''reddit'',''reddit-archive'',''youtube'',''tiktok'',''facebook'',''threads'',''hackernews'');
                WITH admitted AS (
                    SELECT *,ROW_NUMBER() OVER(PARTITION BY WorkspaceId,ContentId ORDER BY AdmittedUtc,RunId) AS n FROM [WorkspaceCollectionItems]
                )
                INSERT INTO [WorkspaceContentGrants] ([WorkspaceId],[ContentId],[AdmissionRunId],[Status],[Revision],[RevocationReason],[CreatedUtc],[RevokedUtc])
                SELECT WorkspaceId,ContentId,RunId,N''Active'',1,N'''',SYSUTCDATETIME(),NULL FROM admitted WHERE n=1;
                INSERT INTO [BusinessAudit] ([ActorId],[Action],[Target],[Note],[CreatedUtc])
                SELECT NULL,N''WorkspaceContentBackfilled'',CONVERT(nvarchar(36),WorkspaceId),N''count=''+CONVERT(nvarchar(20),COUNT_BIG(*)),SYSUTCDATETIME()
                FROM [WorkspaceContentGrants] GROUP BY WorkspaceId;
                ');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WorkspaceContentGrants");

            migrationBuilder.DropTable(
                name: "WorkspaceCollectionItems");
        }
    }
}
