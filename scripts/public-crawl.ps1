[CmdletBinding()]
param([ValidateSet('install','probe','enable','disable')][string]$Action='probe',
      [ValidateSet('all','ddgs','yt-dlp','youtube-comments')][string]$Provider='all', [string]$Python='', [string]$ConfigPath='')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$tool=Join-Path $root 'tools/public-crawl'
if($Action -eq 'install'){
    if($Python){ & $Python (Join-Path $tool 'install.py') --provider $Provider }
    else { & py -3.12 (Join-Path $tool 'install.py') --provider $Provider }
    if($LASTEXITCODE -ne 0){throw 'Public crawl installation failed; application settings were preserved.'};exit 0
}
$names=if($Provider -eq 'all'){@('ddgs','youtube-comments','yt-dlp')}else{@($Provider)}
$rows=@()
foreach($name in $names){
    $exe=Join-Path $root ".local/public-crawl/$name/Scripts/python.exe"
    if(Test-Path -LiteralPath $exe){
        $row=(& $exe (Join-Path $tool 'worker.py') --provider $name --probe)|ConvertFrom-Json
        if($LASTEXITCODE -ne 0){throw "Probe failed: $name"};$rows+=$row
    }else{$rows+=[pscustomobject]@{provider=$name;installed=$false;credentialRequired=$false;liveVerified=$false}}
}
if($Action -eq 'probe'){$rows|Format-Table provider,installed,credentialRequired,liveVerified;exit 0}
$configPath=if($ConfigPath){[IO.Path]::GetFullPath($ConfigPath)}else{Join-Path $root 'backend/src/TopProblem.Api/appsettings.Local.json'}
if(-not(Test-Path -LiteralPath $configPath)){throw 'Configure the existing local SQL Server first with scripts/local.ps1.'}
$config=Get-Content -LiteralPath $configPath -Raw|ConvertFrom-Json
if(-not $config.CrawlGateways){$config|Add-Member -NotePropertyName CrawlGateways -NotePropertyValue ([pscustomobject]@{Enabled=$false;Providers=@()})}
$selected=@($names|ForEach-Object{"public-$_"})
$providers=@($config.CrawlGateways.Providers|Where-Object{$_.Id -notin $selected})
if($Action -eq 'enable'){
    # This known bridge performs public discovery, never imports a browser login session.
    foreach($existing in $providers){if($existing.Id -eq 'agent-reach-local'){$existing|Add-Member -NotePropertyName PublicDiscovery -NotePropertyValue $true -Force}}
    foreach($row in $rows){
        if(-not $row.installed){throw "Install $($row.provider) first; configuration was preserved."}
        $name=$row.provider
        $providers+=[pscustomobject]@{Id="public-$name";Executable=(Join-Path $root ".local/public-crawl/$name/Scripts/python.exe");
            Arguments=@((Join-Path $tool 'worker.py'),'--provider',$name);PublicDiscovery=($name -eq 'ddgs');
            FetchPriority=if($name -eq 'youtube-comments'){10}elseif($name -eq 'yt-dlp'){20}else{100};
            SearchSources=@(if($name -eq 'ddgs'){'youtube';'facebook';'threads';'tiktok';'reddit'});
            FetchSources=@(if($name -ne 'ddgs'){'youtube'});TimeoutSeconds=45}
    }
}
if($providers.Count -gt 8){throw 'Maximum eight providers; configuration was preserved.'}
foreach($entry in $providers){if($entry.SearchSources -isnot [Array] -or $entry.FetchSources -isnot [Array]){throw 'Invalid provider source arrays; configuration was preserved.'}}
$config.CrawlGateways.Providers=$providers;$config.CrawlGateways.Enabled=$providers.Count -gt 0
$backup=Join-Path $root ('.secrets/appsettings.Local.public-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff')+'.json')
New-Item -ItemType Directory -Path (Split-Path -Parent $backup) -Force|Out-Null
Copy-Item -LiteralPath $configPath -Destination $backup
$temporary="$configPath.public-tmp"
[IO.File]::WriteAllText($temporary,($config|ConvertTo-Json -Depth 40),(New-Object Text.UTF8Encoding($false)))
Move-Item -LiteralPath $temporary -Destination $configPath -Force
Write-Host 'Public crawl profile updated. Restart the local API to apply.'
