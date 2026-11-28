[CmdletBinding()]
param([switch]$Samples, [switch]$ForgetSession, [switch]$Offline, [string]$Email, [switch]$GuiAuth)

$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $runtime) -or
    (-not $ForgetSession -and -not (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.venv\.installed')))) {
    & (Join-Path $PSScriptRoot 'install.ps1')
}

function Test-KokoroReady {
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:7860/health/ready' -TimeoutSec 2 -UseBasicParsing
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

if (-not $ForgetSession -and -not (Test-KokoroReady)) {
    $cache = Join-Path $PSScriptRoot '.cache'
    $log = Join-Path $cache 'kokoro.stderr.log'
    $script = Join-Path $PSScriptRoot 'start-kokoro.ps1'
    $launch = @('-NoProfile', '-File', "`"$script`"")
    if ($Offline) { $launch += '-Offline' }
    Write-Host 'Iniciando o Kokoro local. A primeira inicialização pode baixar o modelo.'
    $kokoro = Start-Process -FilePath (Get-Process -Id $PID).Path -ArgumentList $launch -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $cache 'kokoro.stdout.log') -RedirectStandardError $log -PassThru
    $timeout = [Diagnostics.Stopwatch]::StartNew()
    while (-not (Test-KokoroReady)) {
        if ($kokoro.HasExited -or $timeout.Elapsed.TotalMinutes -ge 5) {
            throw "O Kokoro não ficou disponível em 127.0.0.1:7860. Consulte $log."
        }
        Start-Sleep -Seconds 2
    }
}
$options = @()
if ($Samples) { $options += '--samples' }
if ($ForgetSession) { $options += '--forget-session' }
if ($Email) { $options += @('--email', $Email) }
if ($GuiAuth) { $options += '--gui-auth' }
& $runtime (Join-Path $PSScriptRoot 'agent.py') @options
exit $LASTEXITCODE
