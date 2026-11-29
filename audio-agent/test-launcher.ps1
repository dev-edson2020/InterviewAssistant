$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot 'InterviewAssistant.ps1'
$errors = $null
[System.Management.Automation.Language.Parser]::ParseFile($path, [ref]$null, [ref]$errors) | Out-Null
if ($errors) { throw ($errors | Out-String) }
$text = Get-Content -Raw -Encoding UTF8 -LiteralPath $path
$match = [regex]::Match($text, '(?s)\[xml\]\$xaml = @''\r?\n(.*?)\r?\n''@')
if (-not $match.Success) { throw 'XAML não encontrado.' }
Add-Type -AssemblyName PresentationFramework
[xml]$xaml = $match.Groups[1].Value
$window = [Windows.Markup.XamlReader]::Load([System.Xml.XmlNodeReader]::new($xaml))
foreach ($name in @('BrandIcon','KokoroStatus','AgentStatus','KokoroLight','AgentLight','Email','Message','Start','Stop','OpenApp','BusyIndicator','Autostart')) {
    if (-not $window.FindName($name)) { throw "Controle ausente: $name" }
}
if ($window.FindName('Start').Content.ToString() -match 'abrir') { throw 'Iniciar não deve abrir o aplicativo.' }
$window.Close()
Write-Output 'Sintaxe PowerShell e controles WPF válidos.'

# Execute the launcher's actual background dispatcher with isolated service doubles.
$ast = [System.Management.Automation.Language.Parser]::ParseFile($path, [ref]$null, [ref]$errors)
$definition = $ast.FindAll({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Start-Background' }, $true) | Select-Object -First 1
. ([scriptblock]::Create($definition.Extent.Text))
function Get-Workers { @() }
function Test-Kokoro { $false }
function Read-Owned { @() }
function Get-AgentState($workers) { 'stopped' }
function Start-Owned([string]$name, [string[]]$extra) { Add-Content -LiteralPath (Join-Path $script:cache 'actions.txt') -Value $name }
function Stop-Owned { Add-Content -LiteralPath (Join-Path $script:cache 'actions.txt') -Value 'stop'; return @{ total = 2; remaining = 0 } }
function Get-Snapshot { return @{ ready = $false; agent = 'stopped'; kokoroRunning = $false; owned = 0 } }
$script:root = Join-Path $PSScriptRoot ('.cache\dispatcher-test-' + [guid]::NewGuid().ToString('N'))
$script:cache = $root; New-Item -ItemType Directory -Path $root -Force | Out-Null
$script:statePath = Join-Path $root 'state.json'; $script:settingsPath = Join-Path $root 'settings.json'
$script:powershell = (Get-Process -Id $PID).Path; $script:job = $null
$Email = [Windows.Controls.TextBox]::new(); $Email.Text = 'test@example.invalid'
foreach ($action in @('start','agent','stop','probe')) {
    Start-Background $action
    if (-not $script:job.Handle.AsyncWaitHandle.WaitOne(10000)) { throw "Tempo esgotado: $action" }
    $result = @($script:job.PowerShell.EndInvoke($script:job.Handle))
    if ($script:job.PowerShell.HadErrors) { throw ($script:job.PowerShell.Streams.Error | Out-String) }
    if ($result[-1].snapshot.agent -ne 'stopped') { throw "Estado inválido: $action" }
    $script:job.PowerShell.Dispose(); $script:job = $null
}
if ((Get-Content -Raw (Join-Path $root 'actions.txt')) -notmatch '(?s)kokoro.*agent.*stop') { throw 'Ações em segundo plano não foram executadas.' }
Write-Output 'Operações em segundo plano verificadas com serviços simulados.'
