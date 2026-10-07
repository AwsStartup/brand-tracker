param(
    [string]$BaseUrl = 'http://127.0.0.1:5188',
    [string]$PostUrl = 'https://www.threads.com/@zuck/post/CuVYy5Fvrrd'
)
$ErrorActionPreference = 'Stop'
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$headers = @{}
if ($env:TOPPROBLEM_SMOKE_API_KEY) { $headers['X-Api-Key'] = $env:TOPPROBLEM_SMOKE_API_KEY }
function Call-ThreadsApi([string]$Path, [string]$Method = 'GET', $Body = $null) {
    $params = @{ Uri = "$BaseUrl$Path"; Method = $Method; WebSession = $session; Headers = $headers }
    if ($null -ne $Body) { $params.ContentType = 'application/json'; $params.Body = $Body | ConvertTo-Json -Depth 6 -Compress }
    Invoke-RestMethod @params
}
function Check-Threads([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Wait-ThreadsRun([string]$Id) {
    $deadline = [DateTime]::UtcNow.AddMinutes(2)
    do {
        Start-Sleep -Seconds 2
        $result = Call-ThreadsApi "/api/runs/$Id"
    } while ($result.state -in @('Queued','Running') -and [DateTime]::UtcNow -lt $deadline)
    Check-Threads ($result.state -in @('Partial','Complete')) "Crawl did not succeed: $($result.state) / $($result.errorCode)"
    Check-Threads ($result.errorCode -in @($null,'CommentBudget','RequestBudget','ThreadsPaginationUnavailable','ThreadsRepliesUnverified')) "Source could not deliver expected sample: $($result.errorCode)"
    return $result
}
if ($env:TOPPROBLEM_SMOKE_EMAIL -and $env:TOPPROBLEM_SMOKE_PASSWORD) {
    $headers['X-CSRF-Token'] = (Call-ThreadsApi '/api/account/csrf').token
    $null = Call-ThreadsApi '/api/account/login' POST @{ email = $env:TOPPROBLEM_SMOKE_EMAIL; password = $env:TOPPROBLEM_SMOKE_PASSWORD }
    $headers['X-CSRF-Token'] = (Call-ThreadsApi '/api/account/csrf').token
}
Check-Threads ((Call-ThreadsApi '/api/status').sources.Where({ $_.id -eq 'threads' }).enabled) 'Threads source is disabled'
$match = [regex]::Match($PostUrl, '/(?:post/|t/)([A-Za-z0-9_-]{5,11})')
Check-Threads $match.Success 'A full Threads post URL is required'
$postId = 'threads:t3_' + $match.Groups[1].Value
$escaped = [Uri]::EscapeDataString($postId)
$existing = 0
try { $existing = (Call-ThreadsApi "/api/threads/$escaped/comments?pageSize=50").totalComments }
catch { if ($null -eq $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 404) { throw } }
Check-Threads ($existing -lt 4900) 'Sample is close to the 5000-comment cap; use another post'
$firstLimit = [Math]::Max(20, $existing + 10)
$batch = Call-ThreadsApi '/api/sources/threads/threads/batch' POST @{ urls = @($PostUrl); maxComments = $firstLimit; maxRequests = 6 }
$run = Wait-ThreadsRun $batch.runIds[0]
Check-Threads ($run.observedComments -gt 0 -and $run.requestCount -gt 0) 'No live comments were collected'
$before = $run.observedComments
if ($run.state -eq 'Partial' -and $run.errorCode -in @('RequestBudget','CommentBudget')) {
    $null = Call-ThreadsApi "/api/runs/$($run.id)/resume" POST @{ maxComments = [Math]::Min(5000, $firstLimit + 60); maxRequests = 12 }
    $run = Wait-ThreadsRun $run.id
    Check-Threads ($run.observedComments -gt $before) 'Resume did not add comments'
}
$thread = Call-ThreadsApi "/api/threads/$escaped/export"
$ids = @($thread.comments.id | Sort-Object -Unique -CaseSensitive)
Check-Threads ($ids.Count -eq $thread.comments.Count) 'Duplicate comment IDs'
Check-Threads ($thread.post.source -eq 'threads') 'Wrong source'
$replies = @($thread.comments | Where-Object { $_.parentId -like 'threads:t1_*' })
Check-Threads ($replies.Count -gt 0) 'Sample did not include reply relationships'
$page = Call-ThreadsApi "/api/threads/$escaped/comments?pageSize=50"
Check-Threads ($page.comments.Count -le 50) 'Comment page exceeds requested size'
$search = Call-ThreadsApi '/api/search?source=threads&groupThreads=true'
Check-Threads (@($search.items | Where-Object { $_.id -eq $postId }).Count -eq 1) 'Threads post missing from conversation search'
$summary = [ordered]@{ postCode = $match.Groups[1].Value; runId = $run.id; state = $run.state; reason = $run.errorCode;
    comments = $thread.comments.Count; replies = $replies.Count; requests = $run.requestCount; firstPage = $page.comments.Count;
    reportedBySource = $thread.post.reportedComments; title = $thread.post.title; testedUtc = [DateTime]::UtcNow.ToString('O') }
New-Item -ItemType Directory -Path artifacts -Force | Out-Null
$summary | ConvertTo-Json | Set-Content -LiteralPath artifacts/threads-smoke-summary.json -Encoding utf8
$summary | ConvertTo-Json
