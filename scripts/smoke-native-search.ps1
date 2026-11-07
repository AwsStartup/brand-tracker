param(
    [string]$BaseUrl = 'http://127.0.0.1:5188',
    [string]$Query = 'FPT Internet',
    [string[]]$Platforms = @('youtube'),
    [switch]$Synthesize,
    [ValidateNotNullOrEmpty()][string]$Brand = 'FPT Internet'
)
$ErrorActionPreference = 'Stop'
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$headers = @{}
if ($env:TOPPROBLEM_SMOKE_API_KEY) { $headers['X-Api-Key'] = $env:TOPPROBLEM_SMOKE_API_KEY }
function Call-NativeApi([string]$Path, [string]$Method = 'GET', $Body = $null) {
    $params = @{ Uri = "$BaseUrl$Path"; Method = $Method; WebSession = $session; Headers = $headers }
    if ($null -ne $Body) { $params.ContentType = 'application/json'; $params.Body = $Body | ConvertTo-Json -Depth 6 -Compress }
    Invoke-RestMethod @params
}
if ($env:TOPPROBLEM_SMOKE_EMAIL -and $env:TOPPROBLEM_SMOKE_PASSWORD) {
    $headers['X-CSRF-Token'] = (Call-NativeApi '/api/account/csrf').token
    $null = Call-NativeApi '/api/account/login' POST @{ email = $env:TOPPROBLEM_SMOKE_EMAIL; password = $env:TOPPROBLEM_SMOKE_PASSWORD }
    $headers['X-CSRF-Token'] = (Call-NativeApi '/api/account/csrf').token
}
$run = Call-NativeApi '/api/research/live' POST @{
    q = $Query; focus = $Brand; platforms = $Platforms; requestKey = 'native-smoke-' + [guid]::NewGuid()
    synthesize = [bool]$Synthesize; postsPerPlatform = 1
}
$deadline = [DateTime]::UtcNow.AddMinutes(7)
do {
    Start-Sleep -Seconds 3
    $result = Call-NativeApi "/api/research/live/$($run.id)"
} while ($result.state -in @('Queued','Running') -and [DateTime]::UtcNow -lt $deadline)
if ($result.state -in @('Queued','Running')) {
    $null = Call-NativeApi "/api/research/live/$($run.id)/cancel" POST @{}
    throw 'Native search exceeded the smoke deadline; cancellation requested.'
}
$summary = [ordered]@{
    id = $run.id; state = $result.state; errorCode = $result.errorCode
    progress = $result.progress; posts = @($result.evidence).Count
    previewComments = @($result.evidence | ForEach-Object { $_.comments }).Count
    aiRequested = [bool]$Synthesize; hasAnswer = $null -ne $result.answer
    testedUtc = [DateTime]::UtcNow.ToString('O')
}
New-Item -ItemType Directory -Path artifacts -Force | Out-Null
$summary | ConvertTo-Json -Depth 8 | Set-Content artifacts/native-search-smoke-summary.json -Encoding utf8
$summary | ConvertTo-Json -Depth 8
if ($summary.posts -eq 0) { throw 'No usable post returned; inspect per-platform limitations above.' }
if ($Synthesize -and -not $summary.hasAnswer) { throw 'Evidence was collected but AI did not return an answer.' }
