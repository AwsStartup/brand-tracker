using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TopicCollectionSchedules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Mode",
                table: "CollectionSchedules",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "listing");

            migrationBuilder.AddColumn<string>(
                name: "Query",
                table: "CollectionSchedules",
                type: "nvarchar(250)",
                maxLength: 250,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TimeRange",
                table: "CollectionSchedules",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "all");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Mode",
                table: "CollectionSchedules");

            migrationBuilder.DropColumn(
                name: "Query",
                table: "CollectionSchedules");

            migrationBuilder.DropColumn(
                name: "TimeRange",
                table: "CollectionSchedules");
        }
    }
}
