[CmdletBinding()]
param(
    [ValidateSet('install','probe','enable','disable')][string]$Action = 'probe',
    [ValidateSet('all','facebook-gql','tiktok-api','asyncpraw','evil0ctal')][string]$Provider = 'all',
    [string]$Python = 'python',
    [switch]$Browsers
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tool = Join-Path $root 'tools\crawl-tools'
$secret = Join-Path $root '.secrets\crawl-tools.json'
$configPath = Join-Path $root 'backend\src\TopProblem.Api\appsettings.Local.json'
if (-not (Test-Path -LiteralPath $secret)) {
    New-Item -ItemType Directory -Path (Split-Path -Parent $secret) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $tool 'config.example.json') -Destination $secret
}
if ($Action -eq 'install') {
    $installArgs = @((Join-Path $tool 'install.py'), '--provider', $Provider)
    if ($Browsers) { $installArgs += '--browsers' }
    & $Python @installArgs
    if ($LASTEXITCODE -ne 0) { throw 'Installation failed; existing app configuration was preserved.' }
    exit 0
}
$names = if ($Provider -eq 'all') { @('facebook-gql','tiktok-api','asyncpraw','evil0ctal') } else { @($Provider) }
$rows = @()
foreach ($name in $names) {
    $exe = Join-Path $root ".local\crawl-tools\$name\Scripts\python.exe"
    if (Test-Path -LiteralPath $exe) {
        $wire = & $exe (Join-Path $tool 'worker.py') --provider $name --config $secret --probe
        if ($LASTEXITCODE -ne 0) { throw "Preflight failed for $name; no configuration changed." }
        $row = $wire | ConvertFrom-Json
        $rows += $row
    } else {
        $rows += [pscustomobject]@{ provider=$name; installed=$false; configured=$false; accessApproved=$false; ready=$false; liveVerified=$false }
    }
}
if ($Action -eq 'probe') { $rows | Format-Table provider,installed,configured,browserInstalled,ready,liveVerified; exit 0 }
if (-not (Test-Path -LiteralPath $configPath)) { throw 'Run scripts/local.ps1 -Action setup first.' }
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
if (-not $config.CrawlGateways) { $config | Add-Member -NotePropertyName CrawlGateways -NotePropertyValue ([pscustomobject]@{ Enabled=$false; Providers=@() }) }
$selected = @($names | ForEach-Object { "research-$_" })
$providers = @($config.CrawlGateways.Providers | Where-Object { $_.Id -notin $selected })
if ($Action -eq 'enable') {
    foreach ($row in $rows) {
        if (-not $row.ready) { Write-Host "Skipped $($row.provider): fill private .secrets/crawl-tools.json and run probe."; continue }
        $name = $row.provider
        $source = switch ($name) { 'facebook-gql' {'facebook'} 'asyncpraw' {'reddit'} default {'tiktok'} }
        $providers += [pscustomobject]@{
            Id="research-$name"; Executable=(Join-Path $root ".local\crawl-tools\$name\Scripts\python.exe")
            Arguments=@((Join-Path $tool 'worker.py'),'--provider',$name,'--config',$secret)
            SearchSources=@(); FetchSources=@($source); TimeoutSeconds=45
        }
    }
}
if ($providers.Count -gt 8) { throw 'At most eight crawl providers are allowed. Configuration was preserved.' }
$config.CrawlGateways.Providers = $providers
$config.CrawlGateways.Enabled = $providers.Count -gt 0
$backup = Join-Path $root ('.secrets\appsettings.Local.crawl-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '.json')
Copy-Item -LiteralPath $configPath -Destination $backup
$temporary = "$configPath.crawl-tmp"
[IO.File]::WriteAllText($temporary, ($config | ConvertTo-Json -Depth 40), (New-Object Text.UTF8Encoding($false)))
Move-Item -LiteralPath $temporary -Destination $configPath -Force
Write-Host 'Updated local crawl provider configuration. Restart local API to apply.'
