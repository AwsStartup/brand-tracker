using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class DemoData
{
    public static IReadOnlyList<Content> Create(DateTime now)
    {
        var post = new Content
        {
            Id = "fixture:t3_demo", Source = "fixture", ExternalId = "t3_demo", Kind = "Post", PostId = "fixture:t3_demo",
            Author = "synthetic-author-1", Title = "How do we know who is next at a charging station?",
            Body = "Synthetic discussion for testing conversation search. No real Reddit user content.",
            Community = "demo_ev", Topic = "EV charging queues", CreatedUtc = now.AddDays(-1), Score = 12, ReportedComments = 6
        };
        var all = new List<Content> { post };
        void Add(string id, string parent, string? author, string body, int score) => all.Add(new()
        {
            Id = $"fixture:t1_{id}", Source = "fixture", ExternalId = $"t1_{id}", PostId = post.Id,
            ParentId = parent, Author = author, Body = body, Community = "demo_ev", Score = score,
            CreatedUtc = now.AddHours(-20).AddMinutes(all.Count)
        });
        Add("a", post.Id, "synthetic-author-2", "Every Monday I wait 30 minutes. There is no clear queue and no way to book a slot.", 8);
        Add("b", "fixture:t1_a", "synthetic-author-3", "Me too", 2);
        Add("c", "fixture:t1_a", "synthetic-author-4", "I tried a nearby station instead. I paid $5 more but avoided the queue.", 4);
        Add("d", "fixture:t1_c", "synthetic-author-2", "Did you check availability before leaving?", 1);
        Add("e", post.Id, "synthetic-author-5", "In my area this is rare. I have only waited once in two years.", 3);
        Add("f", "fixture:t1_missing", null, "This parent is missing. The UI must not invent its context.", 0);
        foreach (var c in all)
        {
            c.RetrievedUtc = now; c.ExpiresUtc = now.AddDays(30);
            c.ContentHash = RedditParser.Hash(c.Title, c.Body, c.ParentId, c.Author, c.Availability);
            SignalFilter.Apply(c);
        }
        return all;
    }
}
