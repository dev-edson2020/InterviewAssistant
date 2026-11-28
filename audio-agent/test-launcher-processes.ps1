$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot 'InterviewAssistant.ps1'
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($path, [ref]$null, [ref]$errors)
if ($errors) { throw ($errors | Out-String) }
foreach ($name in @('Read-Owned','Start-Owned','Get-AgentState','Stop-Owned')) {
    $function = $ast.FindAll({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true) | Where-Object Name -eq $name | Select-Object -First 1
    . ([scriptblock]::Create($function.Extent.Text))
}
$script:root = Join-Path $PSScriptRoot ('.cache\launcher-test-' + [guid]::NewGuid().ToString('N'))
$script:cache = $root
New-Item -ItemType Directory -Path $root -Force | Out-Null
$script:statePath = Join-Path $root 'state.json'
$script:powershell = (Get-Process -Id $PID).Path
foreach ($name in @('kokoro', 'agent')) {
    $childFile = Join-Path $root "$name-child.txt"
    $dummy = '$child = Start-Process powershell.exe -ArgumentList ''-NoProfile'',''-Command'',''Start-Sleep -Seconds 90'' -WindowStyle Hidden -PassThru; Set-Content -LiteralPath ''' + $childFile + ''' -Value $child.Id; Start-Sleep -Seconds 90'
    Set-Content -LiteralPath (Join-Path $root "start-$name.ps1") -Value $dummy -Encoding ASCII
}
try {
    Start-Owned 'kokoro' @()
    Start-Owned 'agent' @()
    $records = @(Read-Owned)
    if ($records.Count -ne 2) { throw 'Os dois processos não foram registrados.' }
    for ($i=0; $i -lt 20 -and (-not (Test-Path (Join-Path $root 'kokoro-child.txt')) -or -not (Test-Path (Join-Path $root 'agent-child.txt'))); $i++) { Start-Sleep -Milliseconds 500 }
    if (-not (Test-Path (Join-Path $root 'kokoro-child.txt')) -or -not (Test-Path (Join-Path $root 'agent-child.txt'))) { throw 'Processos filhos de teste não iniciaram.' }
    $childPids = @([int](Get-Content (Join-Path $root 'kokoro-child.txt')), [int](Get-Content (Join-Path $root 'agent-child.txt')))
    $worker = [pscustomobject]@{ ProcessId = $records[1].pid; CommandLine = (Join-Path $root 'agent.py') }
    if ((Get-AgentState @($worker)) -ne 'unverified') { throw 'Processo sem saúde foi considerado conectado.' }
    @{ pid = $worker.ProcessId; state = 'connected'; time = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $root "agent-health-$($worker.ProcessId).json")
    if ((Get-AgentState @($worker)) -ne 'connected') { throw 'Estado de saúde não foi reconhecido.' }
    $result = Stop-Owned
    if ($result.total -ne 2 -or $result.remaining -ne 0) { throw 'Encerramento não confirmado.' }
    foreach ($record in $records) { if (Get-Process -Id $record.pid -ErrorAction SilentlyContinue) { throw 'Processo de teste ainda ativo.' } }
    foreach ($childPid in $childPids) { if (Get-Process -Id $childPid -ErrorAction SilentlyContinue) { throw 'Processo filho ainda ativo.' } }
    'Registro, verificação de saúde e encerramento confirmados.'
} finally {
    foreach ($record in @(Read-Owned)) {
        $process = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
        if ($process -and $process.StartTime -and $process.StartTime.ToUniversalTime().Ticks -eq [long]$record.started) { & taskkill.exe /PID $record.pid /T /F 2>$null | Out-Null }
    }
}
