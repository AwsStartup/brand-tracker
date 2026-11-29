using System.Data;
using System.Net.Mail;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;
public sealed record RegisterInput(string Email,string Name,string Password);
public sealed record LoginInput(string Email,string Password);
public sealed record PasswordInput(string CurrentPassword,string NewPassword);
public sealed record ResetInput(string Email,string Token,string NewPassword);
public sealed class AccountService(ProblemDbContext db,BusinessService business)
{
    private static readonly PasswordHasher<BusinessUser> Hasher=new();
    // A dummy hash keeps unknown-account login on the same password-verification path.
    private static readonly string DummyHash=Hasher.HashPassword(new(),Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));
    public static string Email(string email)
    {
        if(string.IsNullOrWhiteSpace(email)||email.Length>254||!MailAddress.TryCreate(email.Trim(),out var parsed)||parsed.Address!=email.Trim())
            throw new ArgumentException("Địa chỉ email không hợp lệ.");
        return email.Trim().ToLowerInvariant();
    }
    public static void Password(string password)
    {if(password==null||password.Length is < 12 or > 128)throw new ArgumentException("Mật khẩu cần từ 12 đến 128 ký tự.");}
    public async Task<BusinessUser> Register(RegisterInput input,CancellationToken ct,string role="Member")
    {
        Password(input.Password);var email=Email(input.Email);
        if(string.IsNullOrWhiteSpace(input.Name)||input.Name.Trim().Length>120)throw new ArgumentException("Tên cần từ 1 đến 120 ký tự.");
        if(await db.BusinessUsers.AnyAsync(x=>x.Email==email,ct))throw new BusinessException(409,"Không thể đăng ký với email này. Hãy đăng nhập hoặc liên hệ quản trị viên.");
        var user=new BusinessUser{Email=email,Name=input.Name.Trim(),Role=role};user.PasswordHash=Hasher.HashPassword(user,input.Password);
        db.BusinessUsers.Add(user);WorkspaceProvisioning.AddDefault(db,user);business.Audit(user.Id,"AccountCreated",user.Id.ToString());
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException e) when (e.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
        {
            db.ChangeTracker.Clear();throw new BusinessException(409,"Không thể đăng ký với email này. Hãy đăng nhập hoặc liên hệ quản trị viên.");
        }
        return user;
    }
    public async Task<BusinessUser> Login(LoginInput input,CancellationToken ct)
    {
        var email=Email(input.Email);
        if(input.Password==null||input.Password.Length>128)throw new BusinessException(401,"Email hoặc mật khẩu không đúng.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        // Serialize failures for this email, including parallel requests before the account exists.
        var resource="account:"+Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(email)));
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Account busy',1;",ct);
        var user=await db.BusinessUsers.SingleOrDefaultAsync(x=>x.Email==email,ct);
        var valid=Hasher.VerifyHashedPassword(user??new(),user?.PasswordHash??DummyHash,input.Password);
        if(user==null||user.Disabled||user.LockedUntilUtc>DateTime.UtcNow||valid==PasswordVerificationResult.Failed)
        {
            if(user!=null && (user.LockedUntilUtc==null || user.LockedUntilUtc<=DateTime.UtcNow))
            {user!.FailedLogins++;if(user.FailedLogins>=5){user.LockedUntilUtc=DateTime.UtcNow.AddMinutes(15);user.FailedLogins=0;}await db.SaveChangesAsync(ct);}
            await tx.CommitAsync(ct);throw new BusinessException(401,"Email hoặc mật khẩu không đúng, hoặc tài khoản đang tạm khóa.");
        }
        user.FailedLogins=0;user.LockedUntilUtc=null;
        if(valid==PasswordVerificationResult.SuccessRehashNeeded)user.PasswordHash=Hasher.HashPassword(user,input.Password);
        business.Audit(user.Id,"Login",user.Id.ToString());await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return user;
    }
    public static Task SignIn(HttpContext context,BusinessUser user) => context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,
        new ClaimsPrincipal(new ClaimsIdentity([new(ClaimTypes.NameIdentifier,user.Id.ToString()),new("stamp",user.SecurityStamp)],CookieAuthenticationDefaults.AuthenticationScheme)),
        new AuthenticationProperties{IsPersistent=false,ExpiresUtc=DateTimeOffset.UtcNow.AddHours(8)});
    public async Task ChangePassword(Guid id,PasswordInput input,CancellationToken ct)
    {
        Password(input.NewPassword);var user=await db.BusinessUsers.SingleAsync(x=>x.Id==id,ct);
        if(input.CurrentPassword==null||input.CurrentPassword.Length>128||Hasher.VerifyHashedPassword(user,user.PasswordHash,input.CurrentPassword)==PasswordVerificationResult.Failed)
            throw new BusinessException(400,"Mật khẩu hiện tại không đúng.");
        user.PasswordHash=Hasher.HashPassword(user,input.NewPassword);user.SecurityStamp=Guid.NewGuid().ToString("N");user.ResetHash=null;user.ResetExpiresUtc=null;
        business.Audit(id,"PasswordChanged",id.ToString());await db.SaveChangesAsync(ct);
    }
    public async Task<string> IssueReset(Guid actor,Guid id,CancellationToken ct)
    {
        var user=await db.BusinessUsers.SingleOrDefaultAsync(x=>x.Id==id,ct)??throw new BusinessException(404,"Không tìm thấy tài khoản.");
        if(user.Role=="Admin")throw new BusinessException(409,"Admin đổi mật khẩu bằng mật khẩu hiện tại; khôi phục khẩn cấp cần người vận hành server.");
        var token=Convert.ToHexString(RandomNumberGenerator.GetBytes(32));user.ResetHash=Hash(token);user.ResetExpiresUtc=DateTime.UtcNow.AddMinutes(30);
        business.Audit(actor,"ResetIssued",id.ToString());await db.SaveChangesAsync(ct);return token;
    }
    private static string Hash(string s)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
    public async Task Reset(ResetInput input,CancellationToken ct)
    {
        Password(input.NewPassword);var email=Email(input.Email);
        if(input.Token==null||input.Token.Length!=64)throw new BusinessException(400,"Mã khôi phục không hợp lệ hoặc đã hết hạn.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var user=await db.BusinessUsers.SingleOrDefaultAsync(x=>x.Email==email,ct);
        if(user?.ResetHash!=Hash(input.Token)||user.ResetExpiresUtc<=DateTime.UtcNow||user.ResetExpiresUtc==null)throw new BusinessException(400,"Mã khôi phục không hợp lệ hoặc đã hết hạn.");
        user.PasswordHash=Hasher.HashPassword(user,input.NewPassword);user.SecurityStamp=Guid.NewGuid().ToString("N");user.ResetHash=null;user.ResetExpiresUtc=null;user.FailedLogins=0;user.LockedUntilUtc=null;
        business.Audit(user.Id,"PasswordReset",user.Id.ToString());await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
}
