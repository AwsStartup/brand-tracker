using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CommercialPlatformUpgrade : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CrawlApiProviders",
                columns: table => new
                {
                    ProviderId = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Enabled = table.Column<bool>(type: "bit", nullable: false),
                    EncryptedSecretsJson = table.Column<string>(type: "nvarchar(max)", maxLength: 8000, nullable: true),
                    KeyHint = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    DailyQuotaLimit = table.Column<int>(type: "int", nullable: false),
                    MonthlyQuotaLimit = table.Column<int>(type: "int", nullable: false),
                    WarningPercent = table.Column<int>(type: "int", nullable: false),
                    CutoffPercent = table.Column<int>(type: "int", nullable: false),
                    LastProbeUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastProbeState = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    LastProbeMessage = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    UpdatedBy = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CrawlApiProviders", x => x.ProviderId);
                });

            migrationBuilder.CreateTable(
                name: "CrawlApiQuotaBuckets",
                columns: table => new
                {
                    ProviderId = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    PeriodKind = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    PeriodKey = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    UnitsUsed = table.Column<long>(type: "bigint", nullable: false),
                    CallsCount = table.Column<long>(type: "bigint", nullable: false),
                    BlockedCalls = table.Column<long>(type: "bigint", nullable: false),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CrawlApiQuotaBuckets", x => new { x.ProviderId, x.PeriodKind, x.PeriodKey });
                });

            migrationBuilder.CreateTable(
                name: "CrawlSourceSessions",
                columns: table => new
                {
                    Source = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    Enabled = table.Column<bool>(type: "bit", nullable: false),
                    EncryptedPayload = table.Column<string>(type: "nvarchar(max)", maxLength: 160000, nullable: true),
                    AccountHint = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    CookieCount = table.Column<int>(type: "int", nullable: false),
                    HasProxy = table.Column<bool>(type: "bit", nullable: false),
                    HasMsToken = table.Column<bool>(type: "bit", nullable: false),
                    UserAgent = table.Column<string>(type: "nvarchar(1024)", maxLength: 1024, nullable: true),
                    EarliestExpiryUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Status = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    FreezeReason = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    FrozenUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastVerifiedUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Revision = table.Column<long>(type: "bigint", nullable: false),
                    UpdatedBy = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UpdatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CrawlSourceSessions", x => x.Source);
                });

            migrationBuilder.CreateTable(
                name: "StoredArtifacts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    OwnerUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Kind = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: true, collation: "Latin1_General_100_BIN2"),
                    StorageBackend = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    ObjectKey = table.Column<string>(type: "nvarchar(512)", maxLength: 512, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    ByteLength = table.Column<long>(type: "bigint", nullable: false),
                    Sha256 = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ExpiresUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    PurgedUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StoredArtifacts", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "VnPayTransactions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OrderId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TxnRef = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    AmountVnd = table.Column<long>(type: "bigint", nullable: false),
                    VnpTransactionNo = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    BankCode = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    CardType = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    ResponseCode = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    TransactionStatus = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: true),
                    PayDate = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    State = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    ClientIp = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CompletedUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VnPayTransactions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VnPayTransactions_BusinessOrders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "BusinessOrders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CrawlApiQuotaBuckets_PeriodKind_PeriodKey",
                table: "CrawlApiQuotaBuckets",
                columns: new[] { "PeriodKind", "PeriodKey" });

            migrationBuilder.CreateIndex(
                name: "IX_StoredArtifacts_ObjectKey",
                table: "StoredArtifacts",
                column: "ObjectKey",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_StoredArtifacts_WorkspaceId_Kind_CreatedUtc",
                table: "StoredArtifacts",
                columns: new[] { "WorkspaceId", "Kind", "CreatedUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_VnPayTransactions_OrderId_State",
                table: "VnPayTransactions",
                columns: new[] { "OrderId", "State" });

            migrationBuilder.CreateIndex(
                name: "IX_VnPayTransactions_TxnRef",
                table: "VnPayTransactions",
                column: "TxnRef",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CrawlApiProviders");

            migrationBuilder.DropTable(
                name: "CrawlApiQuotaBuckets");

            migrationBuilder.DropTable(
                name: "CrawlSourceSessions");

            migrationBuilder.DropTable(
                name: "StoredArtifacts");

            migrationBuilder.DropTable(
                name: "VnPayTransactions");
        }
    }
}
