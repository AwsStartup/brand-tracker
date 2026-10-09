# Generates local configuration without printing the key or database credentials to the console.
param([string]$OutputPath = 'local-data/operator.json')
$ErrorActionPreference = 'Stop'
$targetPath = [IO.Path]::GetFullPath($OutputPath)
if (Test-Path -LiteralPath $targetPath) { throw 'Output already exists. Choose a new file; key rotation invalidates existing sessions.' }
$parentDirectory = [IO.Path]::GetDirectoryName($targetPath)
[IO.Directory]::CreateDirectory($parentDirectory) | Out-Null
$operatorKey = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$configuration = @{
    AccessKey = $operatorKey
    AccessKeyHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($operatorKey)))
    TenantId = [guid]::NewGuid().ToString()
    BrandId = [guid]::NewGuid().ToString()
}
$json = $configuration | ConvertTo-Json
$stream = [IO.File]::Open($targetPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
try { $bytes = [Text.Encoding]::UTF8.GetBytes($json); $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
Write-Output "Operator configuration saved to $targetPath. Keep this local file out of source control."
