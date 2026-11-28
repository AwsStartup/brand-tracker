[CmdletBinding()]
param(
    [ValidateSet('setup','start','stop','status')][string]$Action = 'start',
    [string]$SqlServer = '.\SQLEXPRESS01',
    [ValidatePattern('^[A-Za-z][A-Za-z0-9_]{0,79}$')][string]$Database = 'BrandTrackerLocal',
    [ValidateRange(1024,65535)][int]$Port = 5188
)
$ErrorActionPreference = 'Stop'
# Windows PowerShell includes System.Data.SqlClient for a password-free local SQL preflight.
if ($PSVersionTable.PSEdition -eq 'Core') {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath -Action $Action -SqlServer $SqlServer -Database $Database -Port $Port
    exit $LASTEXITCODE
}
$projectRoot = Split-Path -Parent $PSScriptRoot
$apiProject = Join-Path $projectRoot 'backend\src\TopProblem.Api'
$configFile = Join-Path $apiProject 'appsettings.Local.json'
$stateDirectory = Join-Path $projectRoot '.local'
$stateFile = Join-Path $stateDirectory 'local-api.json'
$stdoutFile = Join-Path $stateDirectory 'api.stdout.log'
$stderrFile = Join-Path $stateDirectory 'api.stderr.log'
New-Item -ItemType Directory -Path $stateDirectory -Force | Out-Null

function Initialize-LocalConfig {
    if (Test-Path -LiteralPath $configFile) { return }
    $secretDirectory = Join-Path $projectRoot '.secrets'
    New-Item -ItemType Directory -Path $secretDirectory -Force | Out-Null
    $connection = New-Object System.Data.SqlClient.SqlConnectionStringBuilder
    $connection['Data Source'] = $SqlServer
    $connection['Initial Catalog'] = $Database
    $connection['Integrated Security'] = $true
    $connection['Encrypt'] = $true
    $connection['TrustServerCertificate'] = $true
    $connection['Connect Timeout'] = 15
    $config = [ordered]@{
        Urls = "http://127.0.0.1:$Port"
        ConnectionStrings = @{ BrandTracker = $connection.get_ConnectionString() }
        Database = @{ AutoMigrate = $false }
        Business = @{ Enabled = $true; RegistrationEnabled = $true; CheckoutEnabled = $false;
            DataProtectionPath = (Join-Path $secretDirectory 'data-protection'); BootstrapFile = (Join-Path $secretDirectory 'local-admin.txt') }
        Search = @{ FullTextEnabled = $false }
        Intelligence = @{ Enabled = $false }
        Email = @{ Enabled = $false }
        Logging = @{ LogLevel = @{ Default = 'Information'; 'Microsoft.EntityFrameworkCore' = 'Warning' } }
        LiveResearch = @{ Enabled = $true; BrowserScript = (Join-Path $projectRoot 'tools\native-search\search.cjs');
            BrowserChannel = 'msedge'; SessionDirectory = (Join-Path $secretDirectory 'native-search') }
        CrawlGateways = @{ Enabled = $false; Providers = @() }
    }
    $python = Join-Path $projectRoot '.local\agent-reach\Scripts\python.exe'
    if (Test-Path -LiteralPath $python) {
        $config.CrawlGateways = @{ Enabled = $true; FailureThreshold = 2; CooldownSeconds = 120; Providers = @(
            @{ Id = 'agent-reach-local'; Executable = $python; Arguments = @((Join-Path $projectRoot 'tools\agent-reach\bridge.py'));
               SearchSources = @('youtube','reddit','facebook','tiktok','threads'); FetchSources = @('youtube'); TimeoutSeconds = 40 }
        ) }
    }
    [IO.File]::WriteAllText($configFile, ($config | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding($false)))
    Write-Host 'Created private backend/src/TopProblem.Api/appsettings.Local.json'
}

function Invoke-LocalSql([string]$Query, [bool]$Master = $false) {
    $settings = Get-Content -LiteralPath $configFile -Raw | ConvertFrom-Json
    $builder = New-Object System.Data.SqlClient.SqlConnectionStringBuilder $settings.ConnectionStrings.BrandTracker
    if ($Master) { $builder['Initial Catalog'] = 'master' }
    $connection = New-Object System.Data.SqlClient.SqlConnection $builder.get_ConnectionString()
    try {
        $connection.Open()
        $command = $connection.CreateCommand()
        $command.CommandText = $Query
        return $command.ExecuteScalar()
    } finally { $connection.Dispose() }
}

function Get-LocalApiProcess {
    if (-not (Test-Path -LiteralPath $stateFile)) { return $null }
    $saved = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    if ($saved.Root -ne $projectRoot) { throw 'Process state belongs to a different checkout.' }
    $process = Get-Process -Id $saved.ProcessId -ErrorAction SilentlyContinue
    if (-not $process) { return $null }
    if ([Math]::Abs(($process.StartTime.ToUniversalTime() - [DateTime]::Parse($saved.StartedUtc).ToUniversalTime()).TotalSeconds) -gt 1) {
        throw 'Saved PID has been reused; refusing to control it.'
    }
    return $process
}

function Get-LocalUrl {
    $settings = Get-Content -LiteralPath $configFile -Raw | ConvertFrom-Json
    return $settings.Urls.TrimEnd('/')
}

function Test-LocalReady {
    try { return (Invoke-WebRequest -UseBasicParsing -Uri ((Get-LocalUrl) + '/health/ready') -TimeoutSec 2).StatusCode -eq 200 }
    catch { return $false }
}

function Invoke-LocalDotnet([string[]]$Arguments) {
    & dotnet @Arguments
    if ($LASTEXITCODE -ne 0) { throw "dotnet command failed with exit code $LASTEXITCODE" }
}

Initialize-LocalConfig
$env:ASPNETCORE_ENVIRONMENT = 'Development'
if ($Action -eq 'setup') {
    $major = [int](Invoke-LocalSql "SELECT CAST(SERVERPROPERTY('ProductMajorVersion') AS int)" $true)
    if ($major -lt 15) { throw 'Use SQL Server 2019 or newer for this local configuration.' }
    Invoke-LocalDotnet -Arguments @('build', $apiProject, '--verbosity', 'quiet')
    Invoke-LocalDotnet -Arguments @('run', '--project', $apiProject, '--no-launch-profile', '--no-build', '--', '--migrate')
    $adminCount = [int](Invoke-LocalSql "SELECT COUNT(*) FROM dbo.BusinessUsers WHERE Role=N'Admin'")
    if ($adminCount -eq 0) {
        Invoke-LocalDotnet -Arguments @('run', '--project', $apiProject, '--no-launch-profile', '--no-build', '--', '--bootstrap-admin')
    } else { Write-Host 'Existing administrator preserved.' }
    Write-Host 'Setup completed. Administrator credentials: .secrets/local-admin.txt'
    exit 0
}
if ($Action -eq 'stop') {
    $process = Get-LocalApiProcess
    if ($process) {
        & taskkill.exe /PID $process.Id /T /F | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Unable to stop local API process tree.' }
        Write-Host 'Local API stopped. SQL data preserved.'
    } else { Write-Host 'Local API is not running.' }
    exit 0
}
if ($Action -eq 'status') {
    $process = Get-LocalApiProcess
    Write-Host ("API process: " + $(if ($process) { $process.Id } else { 'not running' }))
    Write-Host ("Ready: " + (Test-LocalReady))
    Write-Host ("URL: " + (Get-LocalUrl))
    exit 0
}
if (Get-LocalApiProcess) {
    if (Test-LocalReady) { Write-Host ("Already running: " + (Get-LocalUrl)); exit 0 }
    throw 'A local process exists but is not ready. Inspect .local/api.stderr.log and .local/api.stdout.log.'
}
$configuredPort = ([Uri](Get-LocalUrl)).Port
if (Get-NetTCPConnection -LocalPort $configuredPort -State Listen -ErrorAction SilentlyContinue) {
    throw "Port $configuredPort is already in use. Refusing to stop an unrelated process."
}
Invoke-LocalDotnet -Arguments @('build', $apiProject, '--verbosity', 'quiet')
$dotnetPath = (Get-Command dotnet.exe).Source
$process = Start-Process -FilePath $dotnetPath -ArgumentList @('run','--project',('"' + $apiProject + '"'),'--no-launch-profile','--no-build') `
    -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $stdoutFile -RedirectStandardError $stderrFile -PassThru
@{ Root = $projectRoot; ProcessId = $process.Id; StartedUtc = $process.StartTime.ToUniversalTime().ToString('o') } |
    ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding UTF8
for ($attempt = 0; $attempt -lt 45; $attempt++) {
    if ($process.HasExited) { throw 'API exited. Inspect .local/api.stderr.log and .local/api.stdout.log.' }
    if (Test-LocalReady) { Write-Host ("Running: " + (Get-LocalUrl)); exit 0 }
    Start-Sleep -Seconds 1
    $process.Refresh()
}
throw 'API did not become ready. Inspect .local/api.stderr.log and .local/api.stdout.log.'
