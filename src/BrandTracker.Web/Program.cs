var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/", () => Results.Ok(new
{
    service = "BrandTracker",
    stage = "foundation",
    message = "Bộ khung kỹ thuật; luồng import và dashboard chưa được triển khai."
}));
app.MapGet("/health/live", () => Results.Ok(new { status = "alive" }));
app.MapGet("/health/ready", () => Results.Json(
    new { status = "not_ready", reason = "MVP persistence and processing are not implemented." },
    statusCode: StatusCodes.Status503ServiceUnavailable));

app.Run();
