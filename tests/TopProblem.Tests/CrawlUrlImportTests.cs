using System.IO.Compression;
using System.Text;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CrawlUrlImportTests
{
    private static readonly string[] Mixed = ["https://youtu.be/abcdefghijk", "https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/?rdid=tracking",
        "https://www.threads.net/@test/post/Abcd12345", "https://www.tiktok.com/@test/video/123456789", "https://redd.it/abc", "https://news.ycombinator.com/item?id=123"];
    [Fact] public void DetectsMixedPlatformsAliasesAndDisabledOrUnsafeUrls()
    {
        var result = AutoCrawlBatch.Preview([..Mixed, "https://www.youtube.com/watch?v=abcdefghijk&feature=share", "https://www.facebook.com/3126358697558960"], new(), new());
        Assert.Equal(6, result.Ready); Assert.Equal(2, result.Duplicates); Assert.Equal(0, result.Invalid);
        Assert.Equal(["youtube", "facebook", "threads", "tiktok", "reddit-archive", "hackernews"], result.Rows.Take(6).Select(r=>r.Source));
        result = AutoCrawlBatch.Preview([Mixed[0], "https://youtube.com.evil.test/watch?v=abcdefghijk", "http://localhost/", "https://www.facebook.com/groups/123/", "https://vm.tiktok.com/abc/", "https://user@youtu.be/abcdefghijk"], new() { YouTubeEnabled = false }, new());
        Assert.Equal(6, result.Invalid); Assert.Equal("Disabled", result.Rows[0].State);
        Assert.Throws<ArgumentException>(() => AutoCrawlBatch.Preview(Enumerable.Repeat(Mixed[0],51).ToArray(),new(),new()));
    }
    [Fact] public void TextAndExcelTemplateRoundTripWithoutFormulaEvaluation()
    {
        Assert.Equal(Mixed, CrawlUrlFile.Read(Encoding.UTF8.GetBytes("\uFEFFURL\r\n# chú thích\r\n" + string.Join("\r\n",Mixed)), "txt"));
        Assert.Equal(2, CrawlUrlFile.Read(CrawlUrlFile.Template(), "xlsx").Length);
        Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read([0xff],"txt"));
        Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read([],"xls"));
        Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read(new byte[CrawlUrlFile.MaxBytes+1],"xlsx"));
        Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read(Encoding.UTF8.GetBytes("not a zip"),"xlsx"));
        Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read(Encoding.UTF8.GetBytes(string.Join('\n',Enumerable.Repeat(Mixed[0],51))),"txt"));
    }
    private static byte[] EditWorkbook(string part, Func<string,string> edit)
    {
        using var stream = new MemoryStream(); stream.Write(CrawlUrlFile.Template());
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Update, true)) {
            var entry=zip.GetEntry(part)!; string text; using(var reader=new StreamReader(entry.Open()))text=reader.ReadToEnd();entry.Delete();
            using var writer=new StreamWriter(zip.CreateEntry(part).Open());writer.Write(edit(text));
        }
        return stream.ToArray();
    }
    [Fact] public void ExcelRejectsFormulaExtraColumnsMultiSheetAndExternalRelationships()
    {
        foreach(var edit in new Func<string,string>[] { s=>s.Replace("<is><t>URL", "<f>HYPERLINK()</f><is><t>URL"), s=>s.Replace("r=\"A2\"", "r=\"B2\""), s=>s.Replace(">URL<", ">Other<") })
            Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read(EditWorkbook("xl/worksheets/sheet1.xml",edit),"xlsx"));
        Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read(EditWorkbook("xl/workbook.xml",s=>s.Replace("</sheets>","<sheet name=\"Other\" sheetId=\"2\" r:id=\"rId2\"/></sheets>")),"xlsx"));
        Assert.Throws<ArgumentException>(()=>CrawlUrlFile.Read(EditWorkbook("xl/_rels/workbook.xml.rels",s=>s.Replace("Target=", "TargetMode=\"External\" Target=")),"xlsx"));
    }
    [SqlFact] public async Task MixedSubmissionIsAtomicDeduplicatedAndSafeToRetryConcurrently()
    {
        await using var f=await SqlTestDb.CreateAsync();
        var request=new BatchCrawlRequest([..Mixed,"https://www.facebook.com/3126358697558960"],"Chủ đề",50,6);
        async Task<BatchCrawlResult> Submit() { await using var db=new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(f.Db.Database.GetConnectionString()).Options);return await new AutoCrawlBatch(db,new(),new()).SubmitAsync(request,"same-key",default); }
        var results=await Task.WhenAll(Submit(),Submit());Assert.Single(results,r=>!r.Replayed);Assert.Single(results,r=>r.Replayed);
        Assert.All(results,r=>{Assert.Equal(6,r.Submitted);Assert.Equal(1,r.DuplicatesRemoved);});
        Assert.Equal(6,await f.Db.CrawlRuns.CountAsync());var facebook=await f.Db.CrawlRuns.SingleAsync(r=>r.Source=="facebook");Assert.Contains("/groups/",facebook.SourceUrl);Assert.DoesNotContain("rdid",facebook.SourceUrl);
        var service=new AutoCrawlBatch(f.Db,new(),new());
        await Assert.ThrowsAsync<SourceException>(()=>service.SubmitAsync(request with{MaxComments=99},"same-key",default));
        await Assert.ThrowsAsync<ArgumentException>(()=>service.SubmitAsync(request with{Urls=[Mixed[0],"https://evil.test/"]},"bad",default));
        await Assert.ThrowsAsync<ArgumentException>(()=>new AutoCrawlBatch(f.Db,new(){YouTubeEnabled=false},new()).SubmitAsync(request,"disabled",default));
        Assert.Equal(6,await f.Db.CrawlRuns.CountAsync());Assert.Empty(await f.Db.BusinessUsage.ToArrayAsync());
    }
}
