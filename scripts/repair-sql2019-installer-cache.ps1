param(
    [string]$MediaDirectory = (Join-Path $PSScriptRoot '..\artifacts\installers\sql2019-advanced'),
    [switch]$Apply,
    [switch]$RepairDamagedPatches,
    [string]$PatchMediaDirectory = (Join-Path $PSScriptRoot '..\artifacts\installers\KB5090408-full')
)
$ErrorActionPreference = 'Stop'
if (![Environment]::Is64BitProcess) { throw 'Use 64-bit PowerShell.' }
if ($Apply -and !([Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Apply requires PowerShell Run as Administrator. Without -Apply this script only scans.'
}
# Microsoft KB969052: restore missing MSI/MSP from matching original media.
# Never execute MSI, change registry registrations, or touch SQL 2014.
# Damaged active MSP replacement requires -RepairDamagedPatches and backs up the old file.
function Compress-Guid([string]$Value) {
    $s = ([guid]$Value).ToString('N').ToUpperInvariant()
    $out = ''
    foreach ($range in @(@(0,7),@(8,11),@(12,15))) {
        for ($i=$range[1]; $i -ge $range[0]; $i--) { $out += $s[$i] }
    }
    for ($i=16; $i -lt 32; $i+=2) { $out += [string]$s[$i+1] + [string]$s[$i] }
    return $out
}
function Release-Com($Object) {
    if ($null -ne $Object) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($Object) }
}
function Test-PatchTransforms($Installer, [string]$Path) {
    $summary=$null; $database=$null; $view=$null; $record=$null
    try {
        $summary=$Installer.SummaryInformation($Path,0)
        $required=@(([string]$summary.Property(8)).Split(';') | Where-Object { $_ } | ForEach-Object { $_.TrimStart(':') })
        if ($required.Count -eq 0) { return $false }
        $database=$Installer.OpenDatabase($Path,32)
        $view=$database.OpenView('SELECT `Name` FROM `_Storages`'); [void]$view.Execute()
        $names=@()
        while ($record=$view.Fetch()) { $names += $record.StringData(1); Release-Com $record; $record=$null }
        foreach ($name in $required) { if ($names -cnotcontains $name) { return $false } }
        return $true
    } finally { Release-Com $record; Release-Com $view; Release-Com $database; Release-Com $summary }
}
$userData = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Installer\UserData\S-1-5-18'
$targets = @()
$patchIds = @{}
foreach ($product in Get-ChildItem "$userData\Products") {
    $props = Get-ItemProperty ($product.PSPath + '\InstallProperties') -ErrorAction SilentlyContinue
    if (!$props -or $props.DisplayName -notlike '*SQL Server 2019*') { continue }
    $registration = Get-ItemProperty ('HKLM:\SOFTWARE\Classes\Installer\Products\' + $product.PSChildName)
    $targets += [pscustomobject]@{ Name=$props.DisplayName; Kind='msi'; Code=$registration.PackageCode; Product=$product.PSChildName; Destination=$props.LocalPackage }
    foreach ($patch in Get-ChildItem ($product.PSPath + '\Patches') -ErrorAction SilentlyContinue) {
        $patchProps=Get-ItemProperty $patch.PSPath
        if ($patchProps.State -eq 1) { $patchIds[$patch.PSChildName] = $true }
    }
}
foreach ($id in $patchIds.Keys) {
    $props = Get-ItemProperty "$userData\Patches\$id"
    $targets += [pscustomobject]@{ Name='SQL Server 2019 registered patch'; Kind='msp'; Code=$id; Product=''; Destination=$props.LocalPackage }
}
$installerRoot = [IO.Path]::GetFullPath((Join-Path $env:windir 'Installer'))
$installer = New-Object -ComObject WindowsInstaller.Installer
$missing = @($targets | Where-Object {
    !(Test-Path -LiteralPath $_.Destination) -or
    ($RepairDamagedPatches -and $_.Kind -eq 'msp' -and !(Test-PatchTransforms $installer $_.Destination))
})
$wanted = @{}; foreach ($target in $missing) { $wanted[$target.Kind + ':' + $target.Code] = $true }
$sources = @{}
try {
    $roots = @((Resolve-Path -LiteralPath $MediaDirectory).Path, $PatchMediaDirectory)
    foreach ($root in $roots) {
        if (!(Test-Path -LiteralPath $root)) { continue }
        foreach ($file in Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object { $_.Extension -in @('.msi','.msp') }) {
            $summary=$null; $database=$null; $view=$null; $record=$null
            try {
                $summary=$installer.SummaryInformation($file.FullName,0)
                $code=Compress-Guid (([string]$summary.Property(9)).Substring(0,38))
                $key=$file.Extension.TrimStart('.') + ':' + $code
                if (!$wanted.ContainsKey($key) -or $sources.ContainsKey($key)) { continue }
                $signature=Get-AuthenticodeSignature -LiteralPath $file.FullName
                if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { continue }
                if ($file.Extension -eq '.msp' -and !(Test-PatchTransforms $installer $file.FullName)) { continue }
                $productCode=''
                if ($file.Extension -eq '.msi') {
                    $database=$installer.OpenDatabase($file.FullName,0)
                    $view=$database.OpenView('SELECT `Value` FROM `Property` WHERE `Property` = ''ProductCode''')
                    [void]$view.Execute(); $record=$view.Fetch(); $productCode=Compress-Guid $record.StringData(1)
                }
                $sources[$key]=[pscustomobject]@{ Path=$file.FullName; Product=$productCode; Hash=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash }
            } finally {
                Release-Com $record; Release-Com $view; Release-Com $database; Release-Com $summary
            }
        }
    }
} finally { Release-Com $installer }
$report = @()
foreach ($target in $missing) {
    $destination=[IO.Path]::GetFullPath($target.Destination)
    if ([IO.Path]::GetDirectoryName($destination) -ne $installerRoot -or [IO.Path]::GetExtension($destination) -ne ('.'+$target.Kind)) {
        throw "Unexpected Installer cache destination: $destination"
    }
    $source=$sources[$target.Kind + ':' + $target.Code]
    $state=if($source -and $target.Kind -eq 'msi' -and $source.Product -ne $target.Product){'InstanceTransformRequired'}else{'SourceNotFound'}
    if ($source -and ($target.Kind -eq 'msp' -or $source.Product -eq $target.Product)) {
        $state='Ready'
        if ($Apply) {
            [void][IO.Directory]::CreateDirectory($installerRoot)
            $exists=Test-Path -LiteralPath $destination
            if ($exists) {
                if (!$RepairDamagedPatches -or $target.Kind -ne 'msp') { throw "Refusing overwrite: $destination" }
                $backupDirectory=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot ('..\artifacts\installers\cache-backup-' + [DateTime]::UtcNow.ToString('yyyyMMddHHmmssffff'))))
                [void][IO.Directory]::CreateDirectory($backupDirectory)
                [IO.File]::Copy($destination,(Join-Path $backupDirectory ([IO.Path]::GetFileName($destination))),$false)
            }
            [IO.File]::Copy($source.Path,$destination,$exists)
            if ((Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash -ne $source.Hash) { throw "Hash mismatch: $destination" }
            $state='Restored'
        }
    }
    $report += [pscustomobject]@{ Name=$target.Name; Kind=$target.Kind; State=$state; Destination=$destination; Source=if($source){$source.Path}else{$null}; PackageCode=$target.Code }
}
$reportPath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\artifacts\installers\sql2019-cache-report.json'))
$report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $reportPath -Encoding UTF8
$report | Format-Table State,Name,Destination -AutoSize
Write-Host "Report: $reportPath"
Write-Host "MissingOrDamaged=$($missing.Count); matched=$(@($report | Where-Object { $_.State -in @('Ready','Restored') }).Count); unresolved=$(@($report | Where-Object { $_.State -notin @('Ready','Restored') }).Count)"
if (@($report | Where-Object { $_.State -notin @('Ready','Restored') }).Count -gt 0) { Write-Warning 'Some packages need original media or instance-transform handling. See the report; restoration is partial.' }
if ($Apply -and @($report | Where-Object { $_.Kind -eq 'msp' -and $_.State -ne 'Restored' }).Count -gt 0) {
    throw 'Active patch cache is still incomplete. Obtain full signed patch media before retrying SQL Setup.'
}
