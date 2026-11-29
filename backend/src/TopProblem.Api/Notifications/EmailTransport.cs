using System.Text;
using System.Text.Json;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
using TopProblem.Infrastructure;
namespace TopProblem.Api;

public sealed class EmailOptions
{
    public bool Enabled { get; set; }
    public string Provider { get; set; } = "SMTP"; // SMTP | SES
    public string SesRegion { get; set; } = "ap-southeast-1";
    public string SesCredentials { get; set; } = "iam";
    public string SesConfigurationSet { get; set; } = "";
    public string Host { get; set; } = "";
    public int Port { get; set; } = 587;
    public string Security { get; set; } = "StartTls";
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public string FromAddress { get; set; } = "";
    public string FromName { get; set; } = "BrandTracker";
    public string PublicBaseUrl { get; set; } = "";

    public bool IsSes => string.Equals(Provider, "SES", StringComparison.OrdinalIgnoreCase);

    private bool ValidSenderAndBaseUrl =>
        MailboxAddress.TryParse(FromAddress, out var mail) && mail.Address == FromAddress &&
        Uri.TryCreate(PublicBaseUrl, UriKind.Absolute, out var uri) && uri.Scheme is "https" or "http" &&
        uri.UserInfo.Length == 0 && uri.Query.Length == 0 && uri.Fragment.Length == 0;

    public bool Configured => IsSes
        ? ValidSenderAndBaseUrl && !string.IsNullOrWhiteSpace(SesRegion) && AwsSigV4.HasCredentialSource(SesCredentials)
        : !string.IsNullOrWhiteSpace(Host) && Port is > 0 and <= 65535 &&
          Security is "StartTls" or "SslOnConnect" &&
          MailboxAddress.TryParse(FromAddress, out var mail) && mail.Address == FromAddress &&
          !string.IsNullOrWhiteSpace(Username) && !string.IsNullOrWhiteSpace(Password) &&
          Uri.TryCreate(PublicBaseUrl, UriKind.Absolute, out var uri) && uri.Scheme == "https" &&
          uri.UserInfo.Length == 0 && uri.Query.Length == 0 && uri.Fragment.Length == 0;

    public bool Ready => Enabled && Configured;
}
public sealed record EmailPayload(string To,string Text,string Html);
public sealed class EmailDeliveryException(string code,bool safeToRetry):Exception(code)
{public bool SafeToRetry {get;}=safeToRetry;}
public interface IEmailTransport
{
    Task SendAsync(Guid id,string subject,EmailPayload payload,CancellationToken ct);
}
public interface IRuntimeEmailOptionsProvider
{
    EmailOptions Resolve();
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

public sealed class AwsSesHttpEmailTransport(EmailOptions options, HttpClient http) : IEmailTransport
{
    public async Task SendAsync(Guid id, string subject, EmailPayload payload, CancellationToken ct)
    {
        if (!options.Ready) throw new EmailDeliveryException("EmailNotConfigured", true);
        var creds = await AwsSigV4.ResolveCredentialsAsync(options.SesCredentials, ct)
            ?? throw new EmailDeliveryException("SesCredentialsUnavailable", true);

        var region = string.IsNullOrWhiteSpace(options.SesRegion) ? "ap-southeast-1" : options.SesRegion.Trim();
        var endpoint = new Uri($"https://email.{region}.amazonaws.com/v2/outbound-emails");
        var fromFormatted = string.IsNullOrWhiteSpace(options.FromName)
            ? options.FromAddress
            : $"{options.FromName} <{options.FromAddress}>";

        var bodyObj = new Dictionary<string, object?>
        {
            ["FromEmailAddress"] = fromFormatted,
            ["Destination"] = new { ToAddresses = new[] { payload.To } },
            ["Content"] = new
            {
                Simple = new
                {
                    Subject = new { Data = subject, Charset = "UTF-8" },
                    Body = new
                    {
                        Text = new { Data = payload.Text, Charset = "UTF-8" },
                        Html = new { Data = payload.Html, Charset = "UTF-8" }
                    }
                }
            }
        };
        if (!string.IsNullOrWhiteSpace(options.SesConfigurationSet))
            bodyObj["ConfigurationSetName"] = options.SesConfigurationSet.Trim();

        var jsonBytes = JsonSerializer.SerializeToUtf8Bytes(bodyObj);
        using var req = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = new ByteArrayContent(jsonBytes)
        };
        req.Content.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("application/json");
        AwsSigV4.SignRequest(req, jsonBytes, creds, region, "ses");

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(30));
        using var resp = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
        if (!resp.IsSuccessStatusCode)
        {
            var status = (int)resp.StatusCode;
            throw new EmailDeliveryException($"SesRejected{status}", status is 429 or >= 500);
        }
    }
}

public sealed class DynamicEmailTransport(EmailOptions fallbackOptions, IRuntimeEmailOptionsProvider? runtimeProvider = null) : IEmailTransport, IDisposable
{
    private readonly HttpClient _http = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        Timeout = TimeSpan.FromSeconds(35)
    };

    public Task SendAsync(Guid id, string subject, EmailPayload payload, CancellationToken ct)
    {
        var eff = runtimeProvider?.Resolve() ?? fallbackOptions;
        return eff.IsSes
            ? new AwsSesHttpEmailTransport(eff, _http).SendAsync(id, subject, payload, ct)
            : new SmtpEmailTransport(eff).SendAsync(id, subject, payload, ct);
    }

    public void Dispose() => _http.Dispose();
}
