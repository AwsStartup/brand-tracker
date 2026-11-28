$ErrorActionPreference = "Stop"
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$modelsDir = Join-Path $repoRoot "artifacts\sentiment-models"
if (-not (Test-Path (Join-Path $modelsDir "vi\model.int8.onnx"))) {
    throw "Missing quantized ONNX models at $modelsDir. Run export_onnx.py first."
}
if (-not $env:BRANDTRACKER_SENTIMENT_TOKEN -or $env:BRANDTRACKER_SENTIMENT_TOKEN.Length -lt 32) {
    throw "Set BRANDTRACKER_SENTIMENT_TOKEN (>= 32 random characters) before starting."
}
$env:BRANDTRACKER_SENTIMENT_MODELS = $modelsDir
$python = if (Test-Path "D:\AWS\Sentiment_Analysis\.venv\Scripts\python.exe") {
    "D:\AWS\Sentiment_Analysis\.venv\Scripts\python.exe"
} else {
    "python"
}
Start-Process -FilePath $python -WorkingDirectory $PSScriptRoot -WindowStyle Hidden `
    -ArgumentList @("-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", "5192")
Write-Output "Started local-sentiment worker on http://127.0.0.1:5192"
