using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
namespace TopProblem.Api;

public sealed class EmailOptions
{
    public bool Enabled { get; set; }
    public string Host { get; set; } = "";
    public int Port { get; set; } = 587;
    public string Security { get; set; } = "StartTls";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string FromAddress { get; set; } = "";
    public string FromName { get; set; } = "ProblemRadar";
    public string PublicBaseUrl { get; set; } = "";
    public bool Configured => !string.IsNullOrWhiteSpace(Host) && Port is >0 and <=65535 &&
        Security is "StartTls" or "SslOnConnect" && MailboxAddress.TryParse(FromAddress,out var mail) && mail.Address==FromAddress &&
        !string.IsNullOrWhiteSpace(Username) && !string.IsNullOrWhiteSpace(Password) &&
        Uri.TryCreate(PublicBaseUrl,UriKind.Absolute,out var uri) && uri.Scheme=="https" && uri.UserInfo.Length==0 && uri.Query.Length==0 && uri.Fragment.Length==0;
    public bool Ready => Enabled && Configured;
}
public sealed record EmailPayload(string To,string Text,string Html);
public sealed class EmailDeliveryException(string code,bool safeToRetry):Exception(code)
{public bool SafeToRetry {get;}=safeToRetry;}
public interface IEmailTransport
{
    Task SendAsync(Guid id,string subject,EmailPayload payload,CancellationToken ct);
}
public sealed class SmtpEmailTransport(EmailOptions options):IEmailTransport
{
    public async Task SendAsync(Guid id,string subject,EmailPayload payload,CancellationToken ct)
    {
        if(!options.Ready)throw new EmailDeliveryException("EmailNotConfigured",true);
        var message=new MimeMessage();message.From.Add(new MailboxAddress(options.FromName,options.FromAddress));
        message.To.Add(MailboxAddress.Parse(payload.To));message.Subject=subject;
        message.MessageId=id.ToString("N")+"@"+MailboxAddress.Parse(options.FromAddress).Domain;
        message.Body=new BodyBuilder{TextBody=payload.Text,HtmlBody=payload.Html}.ToMessageBody();
        using var client=new SmtpClient {Timeout=30000};using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);timeout.CancelAfter(TimeSpan.FromSeconds(45));
        var submitting=false;
        try
        {
            await client.ConnectAsync(options.Host,options.Port,options.Security=="SslOnConnect"?SecureSocketOptions.SslOnConnect:SecureSocketOptions.StartTls,timeout.Token);
            await client.AuthenticateAsync(options.Username,options.Password,timeout.Token);
            submitting=true;await client.SendAsync(message,timeout.Token);
            // SMTP acceptance is success. A QUIT failure must never retry an already accepted message.
            try{await client.DisconnectAsync(true,timeout.Token);}catch{}
        }
        catch(Exception e)
        {
            if(e is MailKit.Security.AuthenticationException)throw new EmailDeliveryException("SmtpAuthenticationFailed",false);
            if(e is SmtpCommandException command)
                throw new EmailDeliveryException("SmtpRejected"+(int)command.StatusCode,(int)command.StatusCode is >=400 and <500);
            throw new EmailDeliveryException(submitting?"SmtpAcceptanceUnknown":"SmtpConnectionFailed",!submitting);
        }
    }
}
