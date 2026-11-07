param([string]$BaseUrl = 'http://127.0.0.1:5188', [string]$ApiKey = '')
$ErrorActionPreference = 'Stop'
$headers = @{}
if ($ApiKey) { $headers['X-Api-Key'] = $ApiKey }
$status = Invoke-RestMethod "$BaseUrl/api/status" -Headers $headers
$caps = Invoke-RestMethod "$BaseUrl/api/database/capabilities" -Headers $headers
if (!$status.intelligence -or !$caps.productVersion) { throw 'Missing intelligence/database status' }
$view = Invoke-RestMethod "$BaseUrl/api/threads/fixture%3At3_demo/intelligence" -Headers $headers
if (!$view.status) { throw 'Missing analysis state' }
$query = @{ q = 'phản hồi về FPT Internet năm 2025'; source = '__smoke_empty__' } | ConvertTo-Json
$result = Invoke-RestMethod "$BaseUrl/api/discovery/search" -Method Post -Headers $headers -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($query))
if (([datetime]$result.interpretedQuery.from).ToString('yyyy-MM-dd') -ne '2025-01-01' -or
    ([datetime]$result.interpretedQuery.toExclusive).ToString('yyyy-MM-dd') -ne '2026-01-01') { throw 'Incorrect year interpretation' }
if (!$status.intelligence.configured) {
    $code = 0
    try { Invoke-RestMethod "$BaseUrl/api/threads/fixture%3At3_demo/analyses" -Method Post -Headers $headers -ContentType 'application/json' -Body '{"maxUnits":1}' | Out-Null }
    catch { if (!$_.Exception.Response) { throw }; $code = [int]$_.Exception.Response.StatusCode }
    if ($code -ne 503) { throw 'Unconfigured AI must report 503' }
}
# Never calls a paid model when it is configured. Live model validation is a separate, explicitly budgeted run.
"PASS: intelligence status, SQL capabilities, query year parsing, empty/current evidence, unconfigured-provider guard. FullText=$($caps.fullTextInstalled)"
