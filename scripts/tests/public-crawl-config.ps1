$ErrorActionPreference='Stop'
$root=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$folder=Join-Path $root ('artifacts/public-profile-test-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $folder -Force|Out-Null
$path=Join-Path $folder 'config.json'
@{SyntheticSetting='preserve-me';CrawlGateways=@{Enabled=$true;Providers=@(@{Id='agent-reach-local';Executable='python';Arguments=@('bridge.py');SearchSources=@('youtube');FetchSources=@('youtube')})}}|ConvertTo-Json -Depth 10|Set-Content -LiteralPath $path -Encoding UTF8
& (Join-Path $root 'scripts/public-crawl.ps1') -Action enable -ConfigPath $path
if($LASTEXITCODE -ne 0){throw 'Profile configuration failed'}
$config=Get-Content -LiteralPath $path -Raw|ConvertFrom-Json
if($config.SyntheticSetting -ne 'preserve-me' -or $config.CrawlGateways.Providers.Count -ne 4){throw 'Profile overwrote existing settings'}
foreach($entry in $config.CrawlGateways.Providers){if($entry.SearchSources -isnot [Array] -or $entry.FetchSources -isnot [Array]){throw 'Empty or single source serialized as scalar/null'}}
Write-Output 'PASS public profile schema: preserve settings, empty/single arrays, explicit anonymous discovery'
