$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$settings = Get-Content -LiteralPath (Join-Path $projectRoot 'backend/src/TopProblem.Api/appsettings.Local.json') -Raw | ConvertFrom-Json
if (!$settings.LocalSemantic.Enabled -or $settings.LocalSemantic.Token.Length -lt 32) { throw 'Configure LocalSemantic before starting the worker.' }
$env:PROBLEMRADAR_SEMANTIC_TOKEN = $settings.LocalSemantic.Token
$env:PROBLEMRADAR_SEMANTIC_MODEL = Join-Path $projectRoot 'artifacts/models/multilingual-e5-small'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
$python = Join-Path $projectRoot 'artifacts/semantic-venv/Scripts/python.exe'
$worker = Start-Process -FilePath $python -ArgumentList '-m uvicorn server:app --host 127.0.0.1 --port 5191 --no-access-log' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $projectRoot 'artifacts/semantic.stdout.log') -RedirectStandardError (Join-Path $projectRoot 'artifacts/semantic.stderr.log')
Write-Output "Semantic worker launcher PID: $($worker.Id)"
