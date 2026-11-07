using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TopProblem.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class PaymentReconciliation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AccountSuffix",
                table: "BusinessPayments",
                type: "nvarchar(4)",
                maxLength: 4,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "ReceiverVerified",
                table: "BusinessPayments",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ResolutionNote",
                table: "BusinessPayments",
                type: "nvarchar(800)",
                maxLength: 800,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ResolvedBy",
                table: "BusinessPayments",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ResolvedUtc",
                table: "BusinessPayments",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TransferContent",
                table: "BusinessPayments",
                type: "nvarchar(4000)",
                maxLength: 4000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "TransferType",
                table: "BusinessPayments",
                type: "nvarchar(8)",
                maxLength: 8,
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AccountSuffix",
                table: "BusinessPayments");

            migrationBuilder.DropColumn(
                name: "ReceiverVerified",
                table: "BusinessPayments");

            migrationBuilder.DropColumn(
                name: "ResolutionNote",
                table: "BusinessPayments");

            migrationBuilder.DropColumn(
                name: "ResolvedBy",
                table: "BusinessPayments");

            migrationBuilder.DropColumn(
                name: "ResolvedUtc",
                table: "BusinessPayments");

            migrationBuilder.DropColumn(
                name: "TransferContent",
                table: "BusinessPayments");

            migrationBuilder.DropColumn(
                name: "TransferType",
                table: "BusinessPayments");
        }
    }
}
