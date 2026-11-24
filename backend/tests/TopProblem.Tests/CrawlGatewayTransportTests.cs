using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CrawlGatewayTransportTests
{
    private static async Task<(string Endpoint, Task Serving)> ServeOnceAsync(string status, string headers, string body, Action<string>? inspect = null)
    {
        var listener = new TcpListener(IPAddress.Loopback, 0); listener.Start();
        var endpoint = "http://127.0.0.1:" + ((IPEndPoint)listener.LocalEndpoint).Port + "/v1/execute";
        async Task Serve()
        {
            try
            {
                using var client = await listener.AcceptTcpClientAsync();
                await using var stream = client.GetStream(); using var reader = new StreamReader(stream, Encoding.UTF8, leaveOpen: true);
                var request = new StringBuilder(); var length = 0; var chunked = false; string? line;
                while (!string.IsNullOrEmpty(line = await reader.ReadLineAsync()))
                {
                    request.AppendLine(line);
                    if (line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase)) length = int.Parse(line[15..].Trim());
                    if (line.StartsWith("Transfer-Encoding:", StringComparison.OrdinalIgnoreCase)) chunked = line.Contains("chunked");
                }
                var chars = new char[length]; var used = 0;
                while (used < chars.Length) { var n = await reader.ReadAsync(chars.AsMemory(used)); if (n == 0) break; used += n; }
                request.Append(chars);
                if (chunked)
                    while (true)
                    {
                        var size = Convert.ToInt32((await reader.ReadLineAsync())!.Split(';')[0], 16);
                        if (size == 0) { await reader.ReadLineAsync(); break; }
                        var chunk = new char[size]; await reader.ReadBlockAsync(chunk.AsMemory()); request.Append(chunk);
                        await reader.ReadLineAsync();
                    }
                inspect?.Invoke(request.ToString());
                var bytes = Encoding.UTF8.GetBytes(body);
                var head = Encoding.ASCII.GetBytes($"HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {bytes.Length}\r\nConnection: close\r\n{headers}\r\n");
                await stream.WriteAsync(head); await stream.WriteAsync(bytes);
            }
            finally { listener.Stop(); }
        }
        var serving = Serve(); await Task.Yield(); return (endpoint, serving);
    }

    [Fact]
    public async Task HttpAdapterUsesJsonAndAuthenticationAndReadsVersionedResponse()
    {
        var response = new CrawlGatewayResponse(1, "youtube", "search", Search: new([]));
        string? observed = null;
        var server = await ServeOnceAsync("200 OK", "", JsonSerializer.Serialize(response, Intelligence.Json), value => observed = value);
        using var transport = new CrawlGatewayTransport();
        var result = await transport.SendAsync(new() { Endpoint = server.Endpoint, ApiKey = "test-token" },
            new("search", "youtube", Query: "Thương hiệu"), default);
        await server.Serving;
        Assert.Equal(1, result.SchemaVersion); Assert.Contains("X-Api-Key: test-token", observed);
        Assert.Contains("POST /v1/execute", observed); Assert.Contains("\"operation\":\"search\"", observed);
    }

    [Theory]
    [InlineData("429 Too Many Requests", "Retry-After: 60\r\n", "SourceRateLimited")]
    [InlineData("403 Forbidden", "", "SourceAccessDenied")]
    [InlineData("302 Found", "Location: http://127.0.0.1:1/secret\r\n", "GatewayTransportFailure")]
    public async Task HttpAdapterPreservesTerminalStatusAndNeverFollowsRedirects(string status, string headers, string code)
    {
        var server = await ServeOnceAsync(status, headers, "{}"); using var transport = new CrawlGatewayTransport();
        var error = await Assert.ThrowsAsync<SourceException>(() => transport.SendAsync(new() { Endpoint = server.Endpoint }, new("search", "youtube"), default));
        await server.Serving; Assert.Equal(code, error.Code);
        if (code == "SourceRateLimited") Assert.True(error.RetryAfterUtc > DateTime.UtcNow.AddSeconds(50));
    }

    [Fact]
    public async Task ProcessProtocolKeepsQueryLiteralAndRejectsOversizeOutput()
    {
        using var transport = new CrawlGatewayTransport();
        var provider = new CrawlGatewayDefinition { Executable = "node", Arguments = ["-e",
            "process.stdin.once('data',d=>{let q=JSON.parse(d);process.stdout.write(JSON.stringify({schemaVersion:1,source:q.source,operation:q.operation,errorCode:q.query}))})"] };
        var text = "--timeout 999; $(echo secret)";
        var result = await transport.SendAsync(provider, new("search", "youtube", Query: text), default);
        Assert.Equal(text, result.ErrorCode);
        provider.Arguments = ["-e", "process.stdout.write('x'.repeat(2000001));setTimeout(()=>{},10000)"];
        var error = await Assert.ThrowsAsync<SourceException>(() => transport.SendAsync(provider, new("search", "youtube"), default));
        Assert.Equal("GatewayPayloadTooLarge", error.Code);
    }

    [Fact]
    public async Task ProcessTimeoutIsBoundedAndExternalCancellationIsPropagated()
    {
        using var transport = new CrawlGatewayTransport();
        var provider = new CrawlGatewayDefinition { Executable = "node", Arguments = ["-e", "setTimeout(()=>{},10000)"], TimeoutSeconds = 1 };
        var error = await Assert.ThrowsAsync<SourceException>(() => transport.SendAsync(provider, new("search", "youtube"), default));
        Assert.Equal("GatewayTimeout", error.Code);
        using var cancel = new CancellationTokenSource(100);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => transport.SendAsync(provider, new("search", "youtube"), cancel.Token));
    }
}
