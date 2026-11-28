using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

[CollectionDefinition("AWS container environment", DisableParallelization = true)]
public sealed class AwsContainerEnvironmentCollection;

[Collection("AWS container environment")]
public sealed class AwsContainerCredentialsTests
{
    [Fact]
    public async Task TaskRoleConfiguresS3AndBedrockWithoutStaticKeys()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        await using var endpoint = builder.Build();
        endpoint.Urls.Add("http://127.0.0.1:0");
        var requests = 0;
        endpoint.MapGet("/credentials", () =>
        {
            Interlocked.Increment(ref requests);
            return Results.Json(new
            {
                AccessKeyId = "fixture-access", SecretAccessKey = "fixture-secret", Token = "fixture-session",
                Expiration = DateTime.UtcNow.AddHours(6)
            }, new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = null });
        });
        await endpoint.StartAsync();
        var variables = new[] { "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN",
            "AWS_CONTAINER_CREDENTIALS_RELATIVE_URI", "AWS_CONTAINER_CREDENTIALS_FULL_URI",
            "AWS_CONTAINER_AUTHORIZATION_TOKEN", "AWS_CONTAINER_AUTHORIZATION_TOKEN_FILE" };
        var previous = variables.ToDictionary(name => name, Environment.GetEnvironmentVariable);
        try
        {
            foreach (var name in variables) Environment.SetEnvironmentVariable(name, null);
            Environment.SetEnvironmentVariable("AWS_CONTAINER_CREDENTIALS_FULL_URI", endpoint.Urls.Single() + "/credentials");
            Assert.True(new ArtifactStorageOptions { Provider = "S3", Bucket = "fixture" }.Ready);
            Assert.True(new AiModelOptions { Provider = "Bedrock", Model = "fixture-model" }.Configured);
            Assert.Equal(0, requests);
            Assert.Null(await AwsSigV4.ResolveCredentialsAsync("bedrock-bearer-fixture", CancellationToken.None));
            Assert.Equal(new AwsCredentials("configured", "secret", "session"),
                await AwsSigV4.ResolveCredentialsAsync("configured:secret:session", CancellationToken.None));
            var role = await AwsSigV4.ResolveCredentialsAsync("iam", CancellationToken.None);
            Assert.Equal(new AwsCredentials("fixture-access", "fixture-secret", "fixture-session"), role);
            Assert.Equal(role, await AwsSigV4.ResolveCredentialsAsync(null, CancellationToken.None));
            Assert.Equal(1, requests);
        }
        finally
        {
            foreach (var (name, value) in previous) Environment.SetEnvironmentVariable(name, value);
            await endpoint.StopAsync();
        }
    }
}
