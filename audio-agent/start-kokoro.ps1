[CmdletBinding()]
param([switch]$Offline)

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $runtime)) { throw 'Execute install.ps1 primeiro.' }
$tools = Join-Path $PSScriptRoot '.cache\tools'
$ffmpeg = Join-Path $tools 'ffmpeg-9.1-essentials_build\bin'
if (Test-Path -LiteralPath (Join-Path $ffmpeg 'ffmpeg.exe')) {
    $env:Path = "$ffmpeg;$env:Path"
}
$env:HF_HOME = Join-Path $PSScriptRoot '.cache\huggingface'
$env:KOKOROTTS_SETTINGS_PATH = Join-Path $PSScriptRoot '.cache\kokoro-settings.json'
$env:KOKOROTTS_DEVICE = 'cpu'
$env:HF_HUB_DISABLE_TELEMETRY = '1'
$env:HF_HUB_DISABLE_IMPLICIT_TOKEN = '1'
if ($Offline) {
    $env:HF_HUB_OFFLINE = '1'
    $env:TRANSFORMERS_OFFLINE = '1'
}
Push-Location -LiteralPath $PSScriptRoot
try {
    & $runtime -m uvicorn kokoro_local:create_app --factory --host 127.0.0.1 --port 7860 --no-access-log
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
