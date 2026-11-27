[CmdletBinding()]
param([string]$Python313)

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
$tools = Join-Path $PSScriptRoot '.cache\tools'
New-Item -ItemType Directory -Force -Path $tools | Out-Null

function Get-VerifiedDownload($Name, $Url, $Sha256) {
    $file = Join-Path $tools $Name
    if (-not (Test-Path -LiteralPath $file) -or (Get-FileHash -LiteralPath $file).Hash -ne $Sha256) {
        Write-Host "Baixando $Name..."
        & curl.exe --fail --location --silent --show-error --retry 2 --output $file $Url
        if ($LASTEXITCODE) { throw "Falha ao baixar $Name." }
    }
    if ((Get-FileHash -LiteralPath $file).Hash -ne $Sha256) {
        throw "A verificação SHA-256 falhou para $Name."
    }
    return $file
}

if ($Python313) {
    $python = (Resolve-Path -LiteralPath $Python313).Path
} else {
    $python = Join-Path $tools 'python\python.exe'
    if (-not (Test-Path -LiteralPath $python)) {
        $archive = Get-VerifiedDownload 'cpython-3.13.18.tar.gz' `
            'https://github.com/astral-sh/python-build-standalone/releases/download/20261124/cpython-3.13.18%2B20261124-x86_64-pc-windows-msvc-install_only.tar.gz' `
            '9c22438c8f107dc88505394a87a61aab3504d33d1ce4e22eb177381e5e9b244f'
        & tar.exe -xf $archive -C $tools
        if ($LASTEXITCODE) { throw 'Falha ao extrair o Python portátil.' }
    }
}
& $python -c 'import sys, struct; assert sys.version_info[:2] == (3, 13) and struct.calcsize("P") == 8'
if ($LASTEXITCODE -ne 0) {
    throw 'Python 3.13 de 64 bits é necessário. Use -Python313 com o caminho do executável instalado em paralelo.'
}
if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) {
    throw 'Instale o Git para Windows e abra um novo PowerShell.'
}
$ffmpeg = Join-Path $tools 'ffmpeg-9.1-essentials_build\bin\ffmpeg.exe'
if (-not (Test-Path -LiteralPath $ffmpeg) -and -not (Get-Command ffmpeg.exe -ErrorAction SilentlyContinue)) {
    $archive = Get-VerifiedDownload 'ffmpeg-9.1-essentials_build.zip' `
        'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip' `
        'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd'
    & tar.exe -xf $archive -C $tools
    if ($LASTEXITCODE) { throw 'Falha ao extrair o FFmpeg portátil.' }
}
if (-not (Test-Path -LiteralPath $runtime)) {
    & $python -m venv (Join-Path $PSScriptRoot '.venv')
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar o ambiente isolado.' }
}
$env:PIP_CACHE_DIR = Join-Path $PSScriptRoot '.cache\pip'
& $runtime -m pip install --disable-pip-version-check --no-input --requirement (Join-Path $PSScriptRoot 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar Kokoro no ambiente isolado.' }
& $runtime -m pip check
if ($LASTEXITCODE -ne 0) { throw 'Dependências incompatíveis no ambiente isolado.' }

$config = Join-Path $PSScriptRoot 'config.local.json'
if (-not (Test-Path -LiteralPath $config)) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'config.example.json') -Destination $config
}
New-Item -ItemType File -Force -Path (Join-Path $PSScriptRoot '.venv\.installed') | Out-Null
