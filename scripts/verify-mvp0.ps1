param(
    [string]$BaseUrl = 'http://127.0.0.1:5188',
    [string]$ApiKey = '',
    [switch]$RunAi,
    [ValidateRange(1,10)][int]$MaxUnits = 5,
    [ValidateRange(30,1800)][int]$WaitSeconds = 600
)
$ErrorActionPreference = 'Stop'
$headers = @{}
if ($ApiKey) { $headers['X-Api-Key'] = $ApiKey }
function Call-Api([string]$Path, [string]$Method = 'GET', $Body = $null) {
    $args = @{ Uri = "$BaseUrl$Path"; Method = $Method; Headers = $headers }
    if ($null -ne $Body) { $args.ContentType='application/json'; $args.Body=$Body | ConvertTo-Json -Compress }
    Invoke-RestMethod @args
}
$ready = Call-Api '/health/ready'
if ($ready.status -ne 'ready') { throw 'Database is not ready.' }
$status = Call-Api '/api/status'
$capabilities = Call-Api '/api/database/capabilities'
$result = [ordered]@{
    CheckedUtc=[DateTime]::UtcNow.ToString('o'); DatabaseReady=$true
    FullTextInstalled=$capabilities.fullTextInstalled; SearchEngine=$status.searchEngine
    AiConfigured=[bool]$status.intelligence.configured; LiveAiChecked=$false
    SemanticReview='Pending'; Mvp0Acceptance='PendingLiveAiAndHumanReview'
}
if ($RunAi) {
    if (!$status.intelligence.configured) { throw 'Configure Intelligence provider/model/key, enable it and restart the API before -RunAi.' }
    # Synthetic content only. No crawler/source-network calls. This switch explicitly opts into paid AI calls.
    $seed=Call-Api '/api/demo/seed' 'POST' @{}
    $post=[uri]::EscapeDataString($seed.postId)
    $headers['Idempotency-Key']='mvp0-check-'+[guid]::NewGuid().ToString('N')
    $submission=Call-Api "/api/threads/$post/analyses" 'POST' @{maxUnits=$MaxUnits}
    $deadline=[DateTime]::UtcNow.AddSeconds($WaitSeconds)
    do {
        $run=Call-Api "/api/analyses/$($submission.id)"
        if ($run.state -notin @('Queued','Running')) { break }
        if ([DateTime]::UtcNow -ge $deadline) {
            # Cancel any pending requests when verification times out; the provider may finish an in-flight call.
            try { Call-Api "/api/analyses/$($submission.id)/cancel" 'POST' @{} | Out-Null } catch { Write-Warning 'Cancel did not complete; inspect the analysis run.' }
            throw "Verification timed out. Run: $($submission.id)"
        }
        Start-Sleep -Seconds 2
    } while ($true)
    if ($run.state -notin @('Complete','Partial') -or ($run.errorCode -and $run.errorCode -ne 'UnitBudget')) {
        throw "Analysis did not pass runtime checks: state=$($run.state), reason=$($run.errorCode), run=$($submission.id)"
    }
    $view=Call-Api "/api/threads/$post/intelligence"
    if ($view.run.id -ne $submission.id -or $view.status -eq 'Obsolete') { throw 'Analysis changed during verification; inspect the latest run.' }
    $result['LiveAiChecked']=$true; $result['RunId']=$submission.id; $result['RunState']=$run.state
    $result['ProblemCards']=@($view.problems).Count
    $result['Mvp0Acceptance']='PendingHumanSemanticReview'
    Write-Host "Open the demo thread and review every quote, parent context, stance and need/solution claim. Run=$($submission.id)"
}
$result | ConvertTo-Json
if (!$RunAi) { Write-Host 'Read-only check. No AI requests sent. Use -RunAi after configuring a provider to verify a small synthetic thread.' }
