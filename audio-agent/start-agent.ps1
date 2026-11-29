[CmdletBinding()]
param([switch]$Samples, [switch]$ForgetSession, [switch]$Offline, [string]$Email, [switch]$GuiAuth)

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $runtime) -or
    (-not $ForgetSession -and -not (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.venv\.edge-installed')))) {
    & (Join-Path $PSScriptRoot 'install.ps1')
}

if ($Offline) { throw 'O Edge TTS requer conexão com a internet.' }
$options = @()
if ($Samples) { $options += '--samples' }
if ($ForgetSession) { $options += '--forget-session' }
if ($Email) { $options += @('--email', $Email) }
if ($GuiAuth) { $options += '--gui-auth' }
& $runtime (Join-Path $PSScriptRoot 'agent.py') @options
exit $LASTEXITCODE
