param(
    [string]$BaseUrl = 'http://127.0.0.1:5188',
    [string]$VideoUrl = 'https://www.tiktok.com/@_/video/7171782248281165058'
)
$ErrorActionPreference = 'Stop'
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$headers = @{}
if ($env:TOPPROBLEM_SMOKE_API_KEY) { $headers['X-Api-Key'] = $env:TOPPROBLEM_SMOKE_API_KEY }
function Call-TikTokApi([string]$Path, [string]$Method = 'GET', $Body = $null) {
    $params = @{ Uri = "$BaseUrl$Path"; Method = $Method; WebSession = $session; Headers = $headers }
    if ($null -ne $Body) { $params.ContentType = 'application/json'; $params.Body = $Body | ConvertTo-Json -Depth 6 -Compress }
    Invoke-RestMethod @params
}
function Check-TikTok([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Wait-TikTokRun([string]$Id) {
    $deadline = [DateTime]::UtcNow.AddMinutes(2)
    do {
        Start-Sleep -Seconds 2
        $result = Call-TikTokApi "/api/runs/$Id"
    } while ($result.state -in @('Queued','Running') -and [DateTime]::UtcNow -lt $deadline)
    Check-TikTok ($result.state -in @('Partial','Complete')) "Crawl did not succeed: $($result.state) / $($result.errorCode)"
    Check-TikTok ($result.errorCode -in @($null,'CommentBudget','RequestBudget')) "Source could not deliver expected sample: $($result.errorCode)"
    return $result
}
if ($env:TOPPROBLEM_SMOKE_EMAIL -and $env:TOPPROBLEM_SMOKE_PASSWORD) {
    $headers['X-CSRF-Token'] = (Call-TikTokApi '/api/account/csrf').token
    $null = Call-TikTokApi '/api/account/login' POST @{ email = $env:TOPPROBLEM_SMOKE_EMAIL; password = $env:TOPPROBLEM_SMOKE_PASSWORD }
    $headers['X-CSRF-Token'] = (Call-TikTokApi '/api/account/csrf').token
}
Check-TikTok ((Call-TikTokApi '/api/status').sources.Where({ $_.id -eq 'tiktok' }).enabled) 'TikTok source is disabled'
$match = [regex]::Match($VideoUrl, '/(?:video/|v/)([1-9][0-9]{0,19})')
Check-TikTok $match.Success 'A full TikTok video URL is required'
$postId = 'tiktok:v_' + $match.Groups[1].Value
$escaped = [Uri]::EscapeDataString($postId)
$existing = 0
try { $existing = (Call-TikTokApi "/api/threads/$escaped/comments?pageSize=50").totalComments }
catch { if ($null -eq $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 404) { throw } }
Check-TikTok ($existing -lt 4900) 'Sample is close to the 5000-comment cap; use another video'
$firstLimit = [Math]::Max(20, $existing + 10)
$batch = Call-TikTokApi '/api/sources/tiktok/threads/batch' POST @{ urls = @($VideoUrl); maxComments = $firstLimit; maxRequests = 6 }
$run = Wait-TikTokRun $batch.runIds[0]
Check-TikTok ($run.observedComments -gt 0 -and $run.requestCount -gt 0) 'No live comments were collected'
$before = $run.observedComments
if ($run.state -eq 'Partial') {
    $null = Call-TikTokApi "/api/runs/$($run.id)/resume" POST @{ maxComments = [Math]::Min(5000, $firstLimit + 60); maxRequests = 12 }
    $run = Wait-TikTokRun $run.id
    Check-TikTok ($run.observedComments -gt $before) 'Resume did not add comments'
}
$thread = Call-TikTokApi "/api/threads/$escaped/export"
$ids = @($thread.comments.id | Sort-Object -Unique -CaseSensitive)
Check-TikTok ($ids.Count -eq $thread.comments.Count) 'Duplicate comment IDs'
Check-TikTok ($thread.post.source -eq 'tiktok') 'Wrong source'
$replies = @($thread.comments | Where-Object { $_.parentId -like 'tiktok:c_*' })
Check-TikTok ($replies.Count -gt 0) 'Sample did not include reply relationships'
$page = Call-TikTokApi "/api/threads/$escaped/comments?pageSize=50"
Check-TikTok ($page.comments.Count -le 50) 'Comment page exceeds requested size'
$search = Call-TikTokApi '/api/search?source=tiktok&groupThreads=true'
Check-TikTok (@($search.items | Where-Object { $_.id -eq $postId }).Count -eq 1) 'TikTok post missing from conversation search'
$summary = [ordered]@{ videoId = $match.Groups[1].Value; runId = $run.id; state = $run.state; reason = $run.errorCode;
    comments = $thread.comments.Count; replies = $replies.Count; requests = $run.requestCount; firstPage = $page.comments.Count;
    reportedBySource = $thread.post.reportedComments; title = $thread.post.title; testedUtc = [DateTime]::UtcNow.ToString('O') }
New-Item -ItemType Directory -Path artifacts -Force | Out-Null
$summary | ConvertTo-Json | Set-Content -LiteralPath artifacts/tiktok-smoke-summary.json -Encoding utf8
$summary | ConvertTo-Json
