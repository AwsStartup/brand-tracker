using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class WorkspaceGrantSources : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Source",
                table: "WorkspaceContentGrants",
                type: "nvarchar(24)",
                maxLength: 24,
                nullable: false,
                defaultValue: "");
            migrationBuilder.Sql("EXEC(N'UPDATE g SET [Source]=c.[Source] FROM [WorkspaceContentGrants] g JOIN [Contents] c ON c.Id=g.ContentId');");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Source",
                table: "WorkspaceContentGrants");
        }
    }
}
