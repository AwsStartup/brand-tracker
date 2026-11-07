using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CorpusSemanticIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CorpusEmbedding",
                columns: table => new
                {
                    ContentId = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false, collation: "Latin1_General_100_BIN2"),
                    Space = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: false),
                    DependencyHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Vectors = table.Column<byte[]>(type: "varbinary(max)", nullable: false),
                    IndexedUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CorpusEmbedding", x => new { x.ContentId, x.Space });
                    table.ForeignKey(
                        name: "FK_CorpusEmbedding_Contents_ContentId",
                        column: x => x.ContentId,
                        principalTable: "Contents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CorpusEmbedding");
        }
    }
}
