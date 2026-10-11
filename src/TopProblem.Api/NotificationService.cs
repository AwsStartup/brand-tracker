using System.Data;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed record NotificationChoices(bool Billing,bool Research,bool CollectionDigest);
public sealed record VerificationInput(string Code);
public sealed class NotificationService(ProblemDbContext db,EmailOptions options,IDataProtectionProvider protection)
{
    private readonly IDataProtector protector=protection.CreateProtector("ProblemRadar.EmailPayload.v1");
    public static string Hash(string value)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    internal Task Lock(Guid user,CancellationToken ct)=>db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"notifications:"+user},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Notifications busy',1;",ct);
    internal async Task<NotificationPreference> Preference(BusinessUser user,CancellationToken ct)
    {
        var p=await db.Set<NotificationPreference>().SingleOrDefaultAsync(x=>x.UserId==user.Id,ct);
        if(p==null){p=new(){UserId=user.Id,Email=user.Email};db.Add(p);}
        if(p.Email!=user.Email){p.Email=user.Email;p.VerifiedUtc=null;p.VerificationHash=null;p.Billing=false;p.Research=false;p.CollectionDigest=false;}
        return p;
    }
    public async Task SaveAsync(BusinessUser user,NotificationChoices input,CancellationToken ct)
    {
        if(input.CollectionDigest && user.Role!="Admin")throw new BusinessException(403,"Bản tin thu thập dành cho quản trị viên.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock(user.Id,ct);
        var p=await Preference(user,ct);
        if((input.Billing||input.Research||input.CollectionDigest)&&p.VerifiedUtc==null)throw new BusinessException(409,"Xác minh email trước khi bật thông báo.");
        if(input.Billing&&!p.Billing||input.Research&&!p.Research||input.CollectionDigest&&!p.CollectionDigest)p.EnabledSinceUtc=DateTime.UtcNow;
        p.Billing=input.Billing;p.Research=input.Research;p.CollectionDigest=input.CollectionDigest;
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public async Task RequestVerificationAsync(BusinessUser user,CancellationToken ct)
    {
        if(!options.Ready)throw new BusinessException(503,"Email chưa được cấu hình trên server.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock(user.Id,ct);
        var p=await Preference(user,ct);var now=DateTime.UtcNow;
        if(p.VerifiedUtc!=null){await tx.CommitAsync(ct);return;}
        if(p.VerificationRequestedUtc>now.AddMinutes(-2)||await db.Set<EmailNotification>().CountAsync(n=>n.UserId==user.Id&&n.Category=="Verification"&&n.CreatedUtc>now.AddDays(-1),ct)>=5)
            throw new BusinessException(429,"Chờ 2 phút trước khi gửi lại; tối đa 5 mã mỗi ngày.");
        var code=RandomNumberGenerator.GetInt32(100000,1000000).ToString();
        p.VerificationHash=Hash(user.Id+":"+code);p.VerificationExpiresUtc=now.AddMinutes(20);p.VerificationRequestedUtc=now;p.VerificationAttempts=0;
        await db.Set<EmailNotification>().Where(n=>n.UserId==user.Id&&n.Category=="Verification"&&n.State=="Pending")
            .ExecuteUpdateAsync(x=>x.SetProperty(n=>n.State,"Cancelled").SetProperty(n=>n.ProtectedPayload,""),ct);
        await QueueAsync(user,"verify:"+Guid.NewGuid(),"Verification","Xác minh email ProblemRadar",$"Mã xác minh của bạn: {code}. Mã có hiệu lực 20 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.","account",p.VerificationExpiresUtc.Value,ct);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public async Task VerifyAsync(BusinessUser user,string? code,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);await Lock(user.Id,ct);
        var p=await Preference(user,ct);var valid=code is {Length:6} && code.All(char.IsAsciiDigit) && p.VerificationHash==Hash(user.Id+":"+code)
            && p.VerificationExpiresUtc>DateTime.UtcNow && p.VerificationAttempts<5;
        p.VerificationAttempts++;
        if(valid){p.VerifiedUtc=DateTime.UtcNow;p.VerificationHash=null;p.VerificationExpiresUtc=null;}
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        if(!valid)throw new BusinessException(400,"Mã không đúng, hết hạn hoặc đã nhập sai quá 5 lần. Yêu cầu mã mới.");
    }
    internal async Task QueueAsync(BusinessUser user,string key,string category,string subject,string text,string route,DateTime expires,CancellationToken ct)
    {
        if(await db.Set<EmailNotification>().AnyAsync(n=>n.UserId==user.Id&&n.EventKey==key,ct))return;
        var url=options.PublicBaseUrl.TrimEnd('/')+"/#"+route;
        var account=options.PublicBaseUrl.TrimEnd('/')+"/#account";
        var plain=$"{text}\n\nMở ProblemRadar: {url}\nTùy chọn nhận email: {account}";
        var html=$"<html lang=\"vi\"><body style=\"font-family:Arial,sans-serif;line-height:1.6;color:#172033\"><h2>{WebUtility.HtmlEncode(subject)}</h2><p>{WebUtility.HtmlEncode(text).Replace("\n","<br>")}</p><p><a href=\"{WebUtility.HtmlEncode(url)}\">Mở ProblemRadar</a></p><small><a href=\"{WebUtility.HtmlEncode(account)}\">Quản lý thông báo email</a></small></body></html>";
        db.Add(new EmailNotification{UserId=user.Id,EventKey=key,Category=category,Subject=subject,
            ProtectedPayload=protector.Protect(JsonSerializer.Serialize(new EmailPayload(user.Email,plain,html))),ExpiresUtc=expires});
    }
    internal EmailPayload Read(EmailNotification n)=>JsonSerializer.Deserialize<EmailPayload>(protector.Unprotect(n.ProtectedPayload))!;
}
