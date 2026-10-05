param(
    [string]$MediaDirectory = (Join-Path $PSScriptRoot '..\artifacts\installers\sql2019-advanced'),
    [string]$Instance = 'SQLEXPRESS01',
    [switch]$RepairInstallerCache
)
$ErrorActionPreference = 'Stop'
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Windows Administrator is required. Run this script in an elevated PowerShell.'
}
if ($Instance -ne 'SQLEXPRESS01') { throw 'This reviewed installer targets SQLEXPRESS01 only.' }
if ($RepairInstallerCache) {
    & (Join-Path $PSScriptRoot 'repair-sql2019-installer-cache.ps1') -MediaDirectory $MediaDirectory -Apply -RepairDamagedPatches
}
$setupPath = (Resolve-Path -LiteralPath (Join-Path $MediaDirectory 'setup.exe')).Path
$signature = Get-AuthenticodeSignature -LiteralPath $setupPath
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') {
    throw 'SQL Setup must have a valid Microsoft signature.'
}
$logDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\artifacts\installers'))
# Add only FullText to the existing instance. Do not recreate the engine or auto-reboot.
$process = Start-Process -FilePath $setupPath -ArgumentList @('/Q','/ACTION=Install','/FEATURES=FullText',
    '/INSTANCENAME=SQLEXPRESS01','/IACCEPTSQLSERVERLICENSETERMS','/UPDATEENABLED=False','/INDICATEPROGRESS') -WorkingDirectory (Split-Path $setupPath) -WindowStyle Hidden -PassThru -Wait
@{ ExitCode = $process.ExitCode; FinishedUtc = [DateTime]::UtcNow.ToString('o'); Instance = $Instance } |
    ConvertTo-Json | Set-Content -LiteralPath (Join-Path $logDirectory 'fulltext-install-result.json')
if ($process.ExitCode -notin @(0,3010)) {
    $summary = 'C:\Program Files\Microsoft SQL Server\150\Setup Bootstrap\Log\Summary.txt'
    if (Test-Path -LiteralPath $summary) {
        Get-Content -LiteralPath $summary | Select-String '^  (Final result|Exit message|Exit code)' | ForEach-Object { Write-Host $_.Line }
    }
    throw "SQL Setup failed: $($process.ExitCode). See $summary. For missing cache files, run with -RepairInstallerCache."
}
if ($process.ExitCode -eq 3010) { Write-Warning 'Setup requests a restart. No restart was performed.' }
