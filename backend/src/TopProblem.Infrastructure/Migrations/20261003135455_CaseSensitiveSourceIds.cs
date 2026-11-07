using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CaseSensitiveSourceIds : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM sys.fulltext_indexes WHERE object_id = OBJECT_ID('Contents')) EXEC(N'DROP FULLTEXT INDEX ON Contents;');");
            migrationBuilder.DropForeignKey(name: "FK_MetricSnapshots_Contents_ContentId", table: "MetricSnapshots");
            migrationBuilder.DropPrimaryKey(name: "PK_Contents", table: "Contents");

            migrationBuilder.AlterColumn<string>(
                name: "ContentId",
                table: "MetricSnapshots",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: false,
                collation: "Latin1_General_100_BIN2",
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180);

            migrationBuilder.AlterColumn<string>(
                name: "PostExternalId",
                table: "CrawlRuns",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: false,
                collation: "Latin1_General_100_BIN2",
                oldClrType: typeof(string),
                oldType: "nvarchar(32)",
                oldMaxLength: 32);

            migrationBuilder.AlterColumn<string>(
                name: "PostId",
                table: "Contents",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: true,
                collation: "Latin1_General_100_BIN2",
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ParentId",
                table: "Contents",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: true,
                collation: "Latin1_General_100_BIN2",
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ExternalId",
                table: "Contents",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: false,
                collation: "Latin1_General_100_BIN2",
                oldClrType: typeof(string),
                oldType: "nvarchar(128)",
                oldMaxLength: 128);

            migrationBuilder.AlterColumn<string>(
                name: "Id",
                table: "Contents",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: false,
                collation: "Latin1_General_100_BIN2",
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180);

            migrationBuilder.AddPrimaryKey(name: "PK_Contents", table: "Contents", column: "Id");
            migrationBuilder.AddForeignKey(name: "FK_MetricSnapshots_Contents_ContentId", table: "MetricSnapshots", column: "ContentId",
                principalTable: "Contents", principalColumn: "Id", onDelete: ReferentialAction.Cascade);
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM sys.fulltext_catalogs WHERE name = 'TopProblemSearch') EXEC(N'CREATE FULLTEXT INDEX ON Contents(Title LANGUAGE 1033, Body LANGUAGE 1033) KEY INDEX PK_Contents ON TopProblemSearch WITH CHANGE_TRACKING AUTO;');", suppressTransaction: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM sys.fulltext_indexes WHERE object_id = OBJECT_ID('Contents')) EXEC(N'DROP FULLTEXT INDEX ON Contents;');");
            migrationBuilder.DropForeignKey(name: "FK_MetricSnapshots_Contents_ContentId", table: "MetricSnapshots");
            migrationBuilder.DropPrimaryKey(name: "PK_Contents", table: "Contents");

            migrationBuilder.AlterColumn<string>(
                name: "ContentId",
                table: "MetricSnapshots",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180,
                oldCollation: "Latin1_General_100_BIN2");

            migrationBuilder.AlterColumn<string>(
                name: "PostExternalId",
                table: "CrawlRuns",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(32)",
                oldMaxLength: 32,
                oldCollation: "Latin1_General_100_BIN2");

            migrationBuilder.AlterColumn<string>(
                name: "PostId",
                table: "Contents",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180,
                oldNullable: true,
                oldCollation: "Latin1_General_100_BIN2");

            migrationBuilder.AlterColumn<string>(
                name: "ParentId",
                table: "Contents",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180,
                oldNullable: true,
                oldCollation: "Latin1_General_100_BIN2");

            migrationBuilder.AlterColumn<string>(
                name: "ExternalId",
                table: "Contents",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(128)",
                oldMaxLength: 128,
                oldCollation: "Latin1_General_100_BIN2");

            migrationBuilder.AlterColumn<string>(
                name: "Id",
                table: "Contents",
                type: "nvarchar(180)",
                maxLength: 180,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(180)",
                oldMaxLength: 180,
                oldCollation: "Latin1_General_100_BIN2");

            migrationBuilder.AddPrimaryKey(name: "PK_Contents", table: "Contents", column: "Id");
            migrationBuilder.AddForeignKey(name: "FK_MetricSnapshots_Contents_ContentId", table: "MetricSnapshots", column: "ContentId",
                principalTable: "Contents", principalColumn: "Id", onDelete: ReferentialAction.Cascade);
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM sys.fulltext_catalogs WHERE name = 'TopProblemSearch') EXEC(N'CREATE FULLTEXT INDEX ON Contents(Title LANGUAGE 1033, Body LANGUAGE 1033) KEY INDEX PK_Contents ON TopProblemSearch WITH CHANGE_TRACKING AUTO;');", suppressTransaction: true);
        }
    }
}
