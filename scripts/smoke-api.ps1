param([string]$BaseUrl = 'http://127.0.0.1:5188', [string]$ApiKey = '')
$ErrorActionPreference = 'Stop'
$headers = @{}
if ($ApiKey) { $headers['X-Api-Key'] = $ApiKey }
function Assert-Condition([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw $Message }
}
function Call-Api([string]$Path, [string]$Method = 'GET', $Body = $null) {
    $params = @{ Uri = "$BaseUrl$Path"; Method = $Method; Headers = $headers; UseBasicParsing = $true }
    if ($null -ne $Body) { $params.ContentType = 'application/json'; $params.Body = $Body | ConvertTo-Json -Depth 5 -Compress }
    Invoke-RestMethod @params
}
function Assert-Status([string]$Path, [string]$Method, $Body, [int]$Expected) {
    $actual = 200
    try { $null = Call-Api $Path $Method $Body }
    catch { if ($null -eq $_.Exception.Response) { throw }; $actual = [int]$_.Exception.Response.StatusCode }
    Assert-Condition ($actual -eq $Expected) "Expected HTTP $Expected for $Path; got $actual"
}
Assert-Condition ((Call-Api '/health/ready').status -eq 'ready') 'Database is not ready'
Assert-Condition ((Call-Api '/api/status').analysisMode -in @('rule-signals-only', 'structured-evidence-extraction')) 'Unexpected analysis mode'
$seed = Call-Api '/api/demo/seed' 'POST' @{}
Assert-Condition ($seed.synthetic -eq $true) 'Expected synthetic fixture'
$search = Call-Api '/api/search?q=queue&source=fixture&kind=Comment'
Assert-Condition ($search.total -eq 2) 'Expected two comment hits with queue'
Assert-Condition ($search.items[0].contextAvailable -eq $true) 'Search lost parent post context'
$thread = Call-Api '/api/threads/fixture%3At3_demo'
Assert-Condition ($thread.metrics.comments -eq 6 -and $thread.metrics.knownParticipants -eq 4 -and $thread.metrics.maxDepth -eq 3) 'Incorrect thread metrics'
$graph = Call-Api '/api/threads/fixture%3At3_demo/graph'
Assert-Condition ($graph.nodes.Count -eq 7 -and $graph.edges.Count -eq 5) 'Incorrect reply graph'
$export = Call-Api '/api/threads/fixture%3At3_demo/export'
Assert-Condition ($export.comments.Count -eq 6 -and $export.post.id -eq 'fixture:t3_demo') 'Export lost conversation structure'
Assert-Status '/api/reddit/discover?subreddit=..%2Fevil' 'GET' $null 400
Assert-Status '/api/reddit/threads/batch' 'POST' @{ urls = @('https://redd.it/abc', 'https://evil.test/comments/def/') } 400
Assert-Status '/api/search?page=0' 'GET' $null 400
Assert-Status '/api/imports/legacy' 'POST' @{ ndjson = '{"id":"smoke","body":"Synthetic smoke record"}'; rightsConfirmed = $false } 400
$recordId = [guid]::NewGuid().ToString('N')
$record = @{ id = $recordId; body = 'Synthetic smoke record'; author = 'test_fixture' } | ConvertTo-Json -Compress
$preview = Call-Api '/api/imports/legacy/preview' 'POST' @{ ndjson = $record }
Assert-Condition ($preview.count -eq 1 -and $preview.orphanComments -eq 1) 'Legacy preview invented parent context'
$null = Call-Api '/api/imports/legacy' 'POST' @{ ndjson = $record; rightsConfirmed = $true }
$null = Call-Api "/api/contents/legacy%3At1_$recordId" 'DELETE'
$null = Call-Api '/api/imports/legacy' 'POST' @{ ndjson = $record; rightsConfirmed = $true }
$after = Call-Api '/api/search?q=Synthetic%20smoke%20record&source=legacy'
Assert-Condition (-not ($after.items.id -contains "legacy:t1_$recordId")) 'Suppressed content was resurrected'
Write-Output 'PASS: health, search, context, metrics, graph, validation, legacy import and suppression.'
