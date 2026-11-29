[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
$requirements = Join-Path $PSScriptRoot 'edge-tts-test-requirements.txt'
$script = Join-Path $PSScriptRoot 'test_edge_tts.py'

if (-not (Test-Path -LiteralPath $runtime)) {
    throw 'Ambiente Python do Interview Assistant não encontrado. Execute primeiro audio-agent\install.ps1.'
}

Write-Host 'Instalando somente a dependência pequena do teste Edge TTS...'
& $runtime -m pip install --disable-pip-version-check --no-input --requirement $requirements
if ($LASTEXITCODE -ne 0) { throw 'Não foi possível instalar edge-tts.' }

Write-Host 'Gerando uma amostra de voz masculina brasileira...'
& $runtime $script
if ($LASTEXITCODE -ne 0) { throw 'A geração de teste falhou. O serviço Edge TTS pode estar indisponível.' }

$output = Join-Path $PSScriptRoot 'samples\edge-antonio.mp3'
if (Test-Path -LiteralPath $output) {
    Write-Host "Abra o arquivo para ouvir: $output"
    Start-Process -FilePath $output
}
