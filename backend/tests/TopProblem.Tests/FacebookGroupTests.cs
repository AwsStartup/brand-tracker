using System.Text;
using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class FacebookGroupTests
{
    private static string Enc(string s) => Convert.ToBase64String(Encoding.UTF8.GetBytes(s));
    private static string Payload(string field = "feature_intervention", string post = "123", bool more = false, bool reply = false)
    {
        var path = reply ? new object[] { "node", "replies_connection", "edges", 0, "node", "feedback", "associated_group", field }
            : ["node", "comment_rendering_instance_for_feed_location", "comments", "edges", 0, "node", "feedback", "associated_group", field];
        var connection = new { edges = new[] { new { node = new { legacy_fbid = "11", body = new { text = "Group comment" },
            feedback = new { id = Enc("feedback:" + post + "_11"), reactors = new { count = 9 }, replies_fields = new { total_count = 0 }, associated_group = new { feature_intervention = (object?)null } } } } },
            page_info = new { has_next_page = more, end_cursor = more ? "next" : null } };
        object node = reply ? new { id = Enc("feedback:123_10"), replies_connection = connection }
            : new { id = Enc("feedback:123"), comment_rendering_instance_for_feed_location = new { comments = connection } };
        return JsonSerializer.Serialize(new { data = new { node }, errors = new[] { new { message = "A server error field_exception occured. Check server logs for details.", severity = "ERROR", path } } });
    }
    private static FacebookClient Client(string payload) => new(new(new(new ScriptedHandler(RedditClientTests.Json(payload))), new RecordingDelay(), 30), new());

    [Fact]
    public async Task UnusedGroupFlagFailureKeepsValidatedCommentsAndPagination()
    {
        var first = await Client(Payload(more: true)).FetchAsync("123", null, new(1), default);
        Assert.Equal("Group comment", first.Contents.Single(c=>c.Kind=="Comment").Body);
        Assert.Equal(9, first.Contents.Single(c=>c.Kind=="Comment").Score); Assert.NotNull(first.NextCursor); Assert.Null(first.Warning);
        Assert.Equal("next", JsonSerializer.Deserialize<FacebookCursor>(first.NextCursor!)!.Pending[0].After);
        var final = await Client(Payload()).FetchAsync("123", null, new(1), default);
        Assert.Equal("FacebookPublicCoverageLimited", final.Warning); Assert.Null(final.NextCursor);
    }
    [Fact]
    public async Task UnusedGroupFlagFailureAlsoPreservesReplyParent()
    {
        var cursor = JsonSerializer.Serialize(new FacebookCursor(1, "123", [new("10", ExpansionToken: "expansion")], [], []));
        var page = await Client(Payload(reply: true)).FetchAsync("123", cursor, new(1), default);
        Assert.Equal("facebook:t1_10", Assert.Single(page.Contents).ParentId); Assert.Equal("FacebookPublicCoverageLimited", page.Warning);
    }
    [Theory]
    [InlineData("body")]
    [InlineData("id")]
    [InlineData("reactions")]
    [InlineData("page_info")]
    public async Task OtherErrorsStillRejectPage(string field) => Assert.Equal("FacebookQueryFailed",
        (await Assert.ThrowsAsync<SourceException>(()=>Client(Payload(field)).FetchAsync("123", null, new(1), default))).Code);

    [Fact]
    public async Task OptionalErrorDoesNotWeakenCrossPostValidation() => Assert.Equal("CrossThreadPayload",
        (await Assert.ThrowsAsync<SourceException>(()=>Client(Payload(post:"999")).FetchAsync("123", null, new(1), default))).Code);

    [Fact]
    public async Task MalformedErrorPathIsRejected() => Assert.Equal("FacebookQueryFailed",
        (await Assert.ThrowsAsync<SourceException>(()=>Client(Payload().Replace("\"edges\",0,", "\"edges\",\"bad\"," )).FetchAsync("123", null, new(1), default))).Code);
}
