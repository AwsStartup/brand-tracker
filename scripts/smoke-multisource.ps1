param([string]$BaseUrl = 'http://127.0.0.1:5188', [string]$ApiKey = '', [switch]$Live)
$ErrorActionPreference = 'Stop'
$headers = @{}
if ($ApiKey) { $headers['X-Api-Key'] = $ApiKey }
function Call-Api([string]$Path, [string]$Method = 'GET', $Body = $null) {
    $params = @{ Uri = "$BaseUrl$Path"; Method = $Method; Headers = $headers; UseBasicParsing = $true; TimeoutSec = 45 }
    if ($null -ne $Body) { $params.ContentType = 'application/json'; $params.Body = $Body | ConvertTo-Json -Depth 5 -Compress }
    Invoke-RestMethod @params
}
function Check([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
$status = Call-Api '/api/status'
Check ($status.sources.id -contains 'reddit-archive' -and $status.sources.id -contains 'youtube') 'Missing source configuration'
foreach ($source in @('reddit-archive', 'youtube')) {
    $result = Call-Api "/api/search?source=$source&pageSize=5"
    foreach ($hit in $result.items) { Check ($hit.source -eq $source) 'Source filter leaked another source' }
}
$actual = 200
try { $null = Call-Api '/api/sources/youtube/threads/batch' 'POST' @{urls=@('https://evil.test/watch?v=jNQXAC9IVRw')} }
catch { if ($null -eq $_.Exception.Response) { throw }; $actual = [int]$_.Exception.Response.StatusCode }
Check ($actual -eq 400) 'Expected rejection of non-YouTube URL'
if ($Live) {
    $targets = @(
        @{ source = 'reddit-archive'; url = 'https://www.reddit.com/comments/ptt967/' },
        @{ source = 'youtube'; url = 'https://www.youtube.com/watch?v=jNQXAC9IVRw' }
    )
    foreach ($target in $targets) {
        $postKey = if ($target.source -eq 'youtube') { 'youtube:v_jNQXAC9IVRw' } else { 'reddit-archive:t3_ptt967' }
        $existingCount = 0
        try { $existingCount = (Call-Api "/api/threads/$([Uri]::EscapeDataString($postKey))").metrics.comments }
        catch { if ($null -eq $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 404) { throw } }
        Check ($existingCount -lt 5000) 'Sample has reached MVP budget cap; select another sample before running live smoke again'
        $sampleBudget = [Math]::Min(5000, [Math]::Max(100, $existingCount + 25))
        $batch = Call-Api "/api/sources/$($target.source)/threads/batch" 'POST' @{urls=@($target.url);maxComments=$sampleBudget;maxRequests=12}
        $deadline = [DateTime]::UtcNow.AddMinutes(3)
        do {
            Start-Sleep -Seconds 2
            $run = Call-Api "/api/runs/$($batch.runIds[0])"
        } while ($run.state -in @('Queued','Running') -and [DateTime]::UtcNow -lt $deadline)
        Check ($run.state -in @('Complete','Partial') -and $run.observedComments -gt 0) "Crawl failed: $($target.source) $($run.state) $($run.errorCode)"
        Check ($run.errorCode -in @($null,'CommentBudget','RequestBudget')) "Source did not complete expected sample: $($run.errorCode)"
        Check ($run.requestCount -gt 0) 'No source request was made; raise the sample budget above existing thread count'
        $thread = Call-Api "/api/threads/$([Uri]::EscapeDataString($run.postId))/export"
        Check ($thread.post.source -eq $target.source -and $thread.comments.Count -gt 0) 'Export lost content/source'
        $unique = @($thread.comments.id | Sort-Object -Unique -CaseSensitive)
        Check ($unique.Count -eq $thread.comments.Count) 'Duplicate comment IDs'
        Write-Output "$($target.source): $($run.state), $($thread.comments.Count) comments, $($thread.metrics.replies) replies, $($run.requestCount) requests"
    }
}
Write-Output 'PASS: source status, source filters, URL validation and requested live samples.'
