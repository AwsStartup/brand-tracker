using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CorpusSemanticIndexTests
{
    private sealed class Encoder : ICorpusEncoder
    {
        public int Passages; public int Queries; public Func<Task>? DuringQuery;
        public async Task<SemanticEncoding> EncodeAsync(string[] texts, bool query, CancellationToken ct)
        {
            ct.ThrowIfCancellationRequested();
            if (query) { Queries++; if (DuringQuery != null) await DuringQuery(); } else Passages += texts.Length;
            return new(CorpusSemanticIndex.Model, texts.Select(t => query || t.Contains("thiếu vốn") ? new float[] {1,0} : new float[] {0,1}).ToArray());
        }
    }
    private static Content Post(string id, int age = 0) => new() { Id="facebook:"+id,ExternalId=id,Kind="Post",Source="facebook",
        PostId="facebook:"+id,Title="Hội thoại",Body="Trao đổi",CreatedUtc=DateTime.UtcNow.AddDays(-age),ExpiresUtc=DateTime.UtcNow.AddDays(10) };
    private static async Task Sync(CorpusSemanticIndex index)
    {
        string? cursor = null;
        do { cursor = (await index.SyncBatchAsync(cursor, 128, default)).Cursor; } while (cursor != null);
    }

    [SqlFact] public async Task OldLowReactionEvidenceIsFoundBeyondRecencyWindowAndSurvivesNewServiceInstance()
    {
        await using var f = await SqlTestDb.CreateAsync(); var old = Post("old", 1000); old.Body="Mình thiếu vốn để nhập hàng"; old.Score=-2;
        f.Db.Contents.AddRange(Enumerable.Range(0,270).Select(i=>Post("recent"+i,i)));
        f.Db.Contents.Add(old); await f.Db.SaveChangesAsync(); var encoder=new Encoder(); var index=new CorpusSemanticIndex(f.Db,encoder);
        await Sync(index); Assert.Equal(271, encoder.Passages);
        var restart = new CorpusSemanticIndex(f.Db, encoder);
        var result=await restart.RetrieveAsync(new("Khó khăn dòng tiền kinh doanh"),default);
        Assert.Equal(old.Id,Assert.Single(result.Seeds).Id); Assert.Equal(271,result.Documents); Assert.Null(result.Error); Assert.True(result.Indexed);
        await Sync(restart); Assert.Equal(271,encoder.Passages); // no re-encoding on query/restart/unchanged sweep
        old.Score=99; old.RawJson="{\"likes\":99}"; await f.Db.SaveChangesAsync();
        await Sync(restart); Assert.Equal(271,encoder.Passages);
        Assert.Empty((await restart.RetrieveAsync(new("q",Source:"youtube"),default)).Seeds);
    }

    [SqlFact] public async Task ParentEditsAndDeletionRejectStaleVectorsBeforeBackgroundRefresh()
    {
        await using var f=await SqlTestDb.CreateAsync(); var p=Post("p");
        var c=new Content{Id="facebook:c",ExternalId="c",Source="facebook",PostId=p.Id,ParentId=p.Id,Body="Mình thiếu vốn",ExpiresUtc=p.ExpiresUtc};
        f.Db.Contents.AddRange(p,c); await f.Db.SaveChangesAsync(); var encoder=new Encoder(); var index=new CorpusSemanticIndex(f.Db,encoder);
        await Sync(index); Assert.Single((await index.RetrieveAsync(new("q"),default)).Seeds);
        await f.Db.Contents.Where(x=>x.Id==p.Id).ExecuteUpdateAsync(s=>s.SetProperty(x=>x.Body,"Ngữ cảnh đã sửa"));
        var stale=await index.RetrieveAsync(new("q"),default); Assert.Empty(stale.Seeds); Assert.Equal("CorpusIndexPending",stale.Error);
        await Sync(index); Assert.Single((await index.RetrieveAsync(new("q"),default)).Seeds);
        encoder.DuringQuery=()=>f.Db.Contents.Where(x=>x.Id==c.Id).ExecuteUpdateAsync(s=>s.SetProperty(x=>x.Availability,"Deleted"));
        Assert.Empty((await index.RetrieveAsync(new("q"),default)).Seeds);
        await Sync(index); Assert.False(await f.Db.Set<CorpusEmbedding>().AnyAsync(e=>e.ContentId==c.Id));
    }

    [SqlFact] public async Task FullTextChunksIncludeTailAndMissingIndexIsReported()
    {
        await using var f=await SqlTestDb.CreateAsync(); var p=Post("long"); p.Body=new string('a',3000)+" thiếu vốn";
        f.Db.Contents.Add(p); await f.Db.SaveChangesAsync(); var encoder=new Encoder(); var index=new CorpusSemanticIndex(f.Db,encoder);
        var pending=await index.RetrieveAsync(new("q"),default); Assert.Equal(0,pending.Documents); Assert.Equal("CorpusIndexPending",pending.Error);
        await Sync(index); Assert.True(encoder.Passages>1); Assert.Single((await index.RetrieveAsync(new("q"),default)).Seeds);
        using var cancelled=new CancellationTokenSource(); cancelled.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>index.RetrieveAsync(new("q"),cancelled.Token));
    }
}
