using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class CommercialDiscounts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "DiscountCode",
                table: "BusinessOrders",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "DiscountId",
                table: "BusinessOrders",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "DiscountVnd",
                table: "BusinessOrders",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.AddColumn<long>(
                name: "ListPriceVnd",
                table: "BusinessOrders",
                type: "bigint",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "BusinessDiscount",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Code = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Percent = table.Column<int>(type: "int", nullable: false),
                    MaxRedemptions = table.Column<int>(type: "int", nullable: false),
                    StartsUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    EndsUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Enabled = table.Column<bool>(type: "bit", nullable: false),
                    FirstPurchaseOnly = table.Column<bool>(type: "bit", nullable: false),
                    PlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    EligibleUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BusinessDiscount", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BusinessDiscount_BusinessPlans_PlanId",
                        column: x => x.PlanId,
                        principalTable: "BusinessPlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_BusinessDiscount_BusinessUsers_EligibleUserId",
                        column: x => x.EligibleUserId,
                        principalTable: "BusinessUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_BusinessOrders_DiscountId_UserId_State",
                table: "BusinessOrders",
                columns: new[] { "DiscountId", "UserId", "State" });

            migrationBuilder.CreateIndex(
                name: "IX_BusinessDiscount_Code",
                table: "BusinessDiscount",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BusinessDiscount_EligibleUserId",
                table: "BusinessDiscount",
                column: "EligibleUserId");

            migrationBuilder.CreateIndex(
                name: "IX_BusinessDiscount_PlanId",
                table: "BusinessDiscount",
                column: "PlanId");

            migrationBuilder.AddForeignKey(
                name: "FK_BusinessOrders_BusinessDiscount_DiscountId",
                table: "BusinessOrders",
                column: "DiscountId",
                principalTable: "BusinessDiscount",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_BusinessOrders_BusinessDiscount_DiscountId",
                table: "BusinessOrders");

            migrationBuilder.DropTable(
                name: "BusinessDiscount");

            migrationBuilder.DropIndex(
                name: "IX_BusinessOrders_DiscountId_UserId_State",
                table: "BusinessOrders");

            migrationBuilder.DropColumn(
                name: "DiscountCode",
                table: "BusinessOrders");

            migrationBuilder.DropColumn(
                name: "DiscountId",
                table: "BusinessOrders");

            migrationBuilder.DropColumn(
                name: "DiscountVnd",
                table: "BusinessOrders");

            migrationBuilder.DropColumn(
                name: "ListPriceVnd",
                table: "BusinessOrders");
        }
    }
}
