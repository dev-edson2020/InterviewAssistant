[CmdletBinding()]
param([switch]$Startup)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
$script:root = $PSScriptRoot
$script:cache = Join-Path $root '.cache'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
$script:statePath = Join-Path $cache 'launcher-processes.json'
$script:settingsPath = Join-Path $cache 'launcher-settings.json'
$script:powershell = (Get-Process -Id $PID).Path
$script:waiting = $false
$script:agentLaunched = $false
$script:agentDeadline = [DateTime]::MinValue
$script:operation = ''
$script:pendingAction = ''
$script:job = $null
$script:lastSnapshot = $null
$script:deadline = [DateTime]::MinValue
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$runCommand = '"{0}" -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "{1}" -Startup' -f $powershell, $PSCommandPath
$created = $false
$mutex = [Threading.Mutex]::new($true, 'Local\InterviewAssistantLauncher', [ref]$created)
if (-not $created) { [System.Windows.MessageBox]::Show('O inicializador já está aberto.', 'InterviewAssistant') | Out-Null; return }

[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Title="InterviewAssistant" Width="440" Height="540" MinWidth="400" MinHeight="520" WindowStartupLocation="CenterScreen" Background="#0D1424" Foreground="#F3F6FF" FontFamily="Segoe UI">
  <Window.Resources>
    <Style TargetType="Button"><Setter Property="Foreground" Value="White"/><Setter Property="Background" Value="#263550"/><Setter Property="BorderBrush" Value="#52627D"/><Setter Property="BorderThickness" Value="1"/><Setter Property="MinHeight" Value="46"/><Setter Property="Padding" Value="14,10"/><Setter Property="Margin" Value="0,4"/><Setter Property="FontSize" Value="14"/><Setter Property="FontWeight" Value="SemiBold"/><Setter Property="Cursor" Value="Hand"/><Setter Property="Template"><Setter.Value><ControlTemplate TargetType="Button"><Border Name="ButtonBorder" Background="{TemplateBinding Background}" BorderBrush="{TemplateBinding BorderBrush}" BorderThickness="{TemplateBinding BorderThickness}" CornerRadius="9" Padding="{TemplateBinding Padding}"><ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border><ControlTemplate.Triggers><Trigger Property="IsMouseOver" Value="True"><Setter TargetName="ButtonBorder" Property="Opacity" Value="0.84"/><Trigger.EnterActions><BeginStoryboard><Storyboard><DoubleAnimation Storyboard.TargetName="ButtonBorder" Storyboard.TargetProperty="Opacity" To="0.84" Duration="0:0:0.12" FillBehavior="Stop"/></Storyboard></BeginStoryboard></Trigger.EnterActions><Trigger.ExitActions><BeginStoryboard><Storyboard><DoubleAnimation Storyboard.TargetName="ButtonBorder" Storyboard.TargetProperty="Opacity" To="1" Duration="0:0:0.12" FillBehavior="Stop"/></Storyboard></BeginStoryboard></Trigger.ExitActions></Trigger><Trigger Property="IsPressed" Value="True"><Setter TargetName="ButtonBorder" Property="Opacity" Value="0.65"/></Trigger><Trigger Property="IsKeyboardFocused" Value="True"><Setter TargetName="ButtonBorder" Property="BorderBrush" Value="#BBAAFF"/><Setter TargetName="ButtonBorder" Property="BorderThickness" Value="2"/></Trigger><Trigger Property="IsEnabled" Value="False"><Setter TargetName="ButtonBorder" Property="Opacity" Value="0.4"/></Trigger></ControlTemplate.Triggers></ControlTemplate></Setter.Value></Setter></Style>
  </Window.Resources>
  <Grid Margin="28"><Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="Auto"/><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
    <StackPanel><StackPanel Orientation="Horizontal"><Image Name="BrandIcon" Width="34" Height="34" Margin="0,0,10,0"/><TextBlock Text="InterviewAssistant" FontSize="23" FontWeight="SemiBold" Foreground="#F3F6FF"/></StackPanel><TextBlock Text="Serviços de áudio" Foreground="#A9B6CE" Margin="0,4,0,18"/></StackPanel>
    <Border Grid.Row="1" Background="#18243A" CornerRadius="10" Padding="16" Margin="0,0,0,12"><StackPanel><StackPanel Orientation="Horizontal" Margin="0,0,0,8"><Ellipse Name="KokoroLight" Width="10" Height="10" Fill="#FBBF24" Margin="0,0,10,0"/><TextBlock Name="KokoroStatus" Text="Kokoro: verificando…"/></StackPanel><StackPanel Orientation="Horizontal"><Ellipse Name="AgentLight" Width="10" Height="10" Fill="#FBBF24" Margin="0,0,10,0"/><TextBlock Name="AgentStatus" Text="Agente: verificando…"/></StackPanel></StackPanel></Border>
    <StackPanel Grid.Row="2"><TextBlock Text="E-mail da conta" Margin="0,0,0,5"/><TextBox Name="Email" Padding="10" Background="#18243A" Foreground="White" BorderBrush="#52627D" ToolTip="Usado para localizar a sessão segura no Windows"/><TextBlock Name="Message" Foreground="#F6CB72" TextWrapping="Wrap" Margin="0,8,0,0"/></StackPanel>
    <StackPanel Grid.Row="3" VerticalAlignment="Center"><ProgressBar Name="BusyIndicator" Height="3" Margin="0,0,0,3" IsIndeterminate="True" Visibility="Collapsed" Foreground="#8B72FF" Background="#263550"/><Button Name="Start" Background="#643BFF" BorderBrush="#643BFF"><StackPanel Orientation="Horizontal"><Path Width="14" Height="14" Margin="0,0,10,0" Stretch="Uniform" Fill="White" Data="M 3,1 L 13,7 L 3,13 Z"/><TextBlock Text="Iniciar serviços"/></StackPanel></Button><Button Name="Stop"><StackPanel Orientation="Horizontal"><Path Width="14" Height="14" Margin="0,0,10,0" Stretch="Uniform" Fill="White" Data="M 2,2 L 12,2 L 12,12 L 2,12 Z"/><TextBlock Text="Encerrar serviços"/></StackPanel></Button><Button Name="OpenApp" Background="Transparent"><StackPanel Orientation="Horizontal"><Path Width="14" Height="14" Margin="0,0,10,0" Stretch="Uniform" Stroke="White" StrokeThickness="1.7" StrokeStartLineCap="Round" StrokeEndLineCap="Round" StrokeLineJoin="Round" Data="M 8,2 L 13,2 L 13,7 M 13,2 L 6,9 M 11,8 L 11,13 L 1,13 L 1,3 L 6,3"/><TextBlock Text="Abrir aplicativo"/></StackPanel></Button></StackPanel>
    <CheckBox Grid.Row="4" Name="Autostart" Content="Iniciar serviços com o Windows" Foreground="#D4DDED" Margin="0,12,0,0"/>
  </Grid>
</Window>
'@
$reader = [System.Xml.XmlNodeReader]::new($xaml)
$window = [Windows.Markup.XamlReader]::Load($reader)
foreach ($name in @('BrandIcon','KokoroStatus','AgentStatus','KokoroLight','AgentLight','Email','Message','Start','Stop','OpenApp','BusyIndicator','Autostart')) { Set-Variable -Name $name -Value $window.FindName($name) }
$icon = [Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new((Join-Path $root 'interview-assistant.ico')))
$window.Icon = $icon; $BrandIcon.Source = $icon
if (Test-Path -LiteralPath $settingsPath) { try { $Email.Text = (Get-Content -Raw -LiteralPath $settingsPath | ConvertFrom-Json).email } catch {} }

function Get-Workers {
    @(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and ($_.CommandLine.Contains((Join-Path $root 'start-kokoro.ps1')) -or $_.CommandLine.Contains((Join-Path $root 'start-agent.ps1')) -or $_.CommandLine.Contains((Join-Path $root 'agent.py')) -or $_.CommandLine.Contains('kokoro_local:create_app')) })
}
function Test-Kokoro {
    try { (Invoke-WebRequest 'http://127.0.0.1:7860/health/ready' -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { $false }
}
function Read-Owned {
    if (Test-Path -LiteralPath $statePath) {
        try {
            $records = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
            foreach ($record in $records) { if ($record.pid -and $record.script) { Write-Output $record } }
        } catch { }
    }
}
function Start-Owned([string]$name, [string[]]$extra) {
    $scriptPath = Join-Path $root "start-$name.ps1"
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $args = @('-NoProfile','-ExecutionPolicy','Bypass','-File', ('"{0}"' -f $scriptPath)) + $extra
    $process = Start-Process -FilePath $powershell -ArgumentList $args -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $cache "launcher-$name-$stamp.out.log") -RedirectStandardError (Join-Path $cache "launcher-$name-$stamp.err.log")
    $record = @{ pid = $process.Id; started = $process.StartTime.ToUniversalTime().Ticks; script = $scriptPath }
    try {
        $records = @(Read-Owned) + @($record)
        ConvertTo-Json -InputObject $records | Set-Content -LiteralPath $statePath -Encoding UTF8
    } catch {
        & taskkill.exe /PID $process.Id /T /F 2>$null | Out-Null
        throw
    }
}
function Get-AgentState($workers) {
    $agents = @($workers | Where-Object { $_.CommandLine -and $_.CommandLine.Contains((Join-Path $root 'agent.py')) })
    foreach ($agent in $agents) {
        $path = Join-Path $cache "agent-health-$($agent.ProcessId).json"
        try {
            $health = Get-Content -Raw -LiteralPath $path | ConvertFrom-Json
            $age = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - [double]$health.time
            if ($health.pid -eq $agent.ProcessId -and $age -ge 0 -and $age -lt $(if ($health.state -eq 'processing') { 600 } else { 45 })) { return $health.state }
        } catch { }
    }
    if ($agents.Count -or ($workers.CommandLine -match 'start-agent.ps1')) { return 'unverified' }
    return 'stopped'
}
function Stop-Owned {
    $remaining = @(); $owned = @(Read-Owned)
    foreach ($record in $owned) {
        $process = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
        $details = Get-CimInstance Win32_Process -Filter "ProcessId=$($record.pid)" -ErrorAction SilentlyContinue
        if ($record.script -in @((Join-Path $root 'start-kokoro.ps1'), (Join-Path $root 'start-agent.ps1')) -and $process -and $details -and $details.CommandLine -and $details.CommandLine.Contains($record.script) -and $process.StartTime.ToUniversalTime().Ticks -eq [long]$record.started) {
            & taskkill.exe /PID $record.pid /T /F 2>$null | Out-Null
            $process.WaitForExit(5000) | Out-Null
            if (-not $process.HasExited) { $remaining += $record }
        } elseif ($process -and $process.StartTime.ToUniversalTime().Ticks -eq [long]$record.started) { $remaining += $record }
    }
    if ($remaining.Count) { ConvertTo-Json -InputObject $remaining | Set-Content -LiteralPath $statePath -Encoding UTF8 }
    else { Remove-Item -LiteralPath $statePath -ErrorAction SilentlyContinue }
    return @{ total = $owned.Count; remaining = $remaining.Count }
}
function Get-Snapshot {
    $workers = @(Get-Workers)
    $owned = 0
    foreach ($record in @(Read-Owned)) {
        $process = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
        $details = $workers | Where-Object { $_.ProcessId -eq $record.pid } | Select-Object -First 1
        if ($process -and $details -and $details.CommandLine.Contains($record.script) -and $process.StartTime.ToUniversalTime().Ticks -eq [long]$record.started) { $owned++ }
    }
    return @{ ready = (Test-Kokoro); agent = (Get-AgentState $workers); kokoroRunning = [bool]($workers.CommandLine -match 'start-kokoro.ps1|kokoro_local:create_app'); owned = $owned }
}
function Start-Background([string]$action) {
    if ($script:job) { return }
    $definitions = foreach ($name in @('Get-Workers','Test-Kokoro','Read-Owned','Start-Owned','Get-AgentState','Stop-Owned','Get-Snapshot')) { "function ${name} {`n$((Get-Item "function:$name").Definition)`n}" }
    $code = ($definitions -join "`n") + @'

param-placeholder
'@
    $code = $code.Replace('param-placeholder', @'
$script:root = $args[0]; $script:cache = $args[1]; $script:statePath = $args[2]; $script:powershell = $args[3]
$action = $args[4]; $email = $args[5]; $settings = $args[6]
$ErrorActionPreference = 'Stop'
switch ($action) {
  'start' {
    @{ email = $email } | ConvertTo-Json | Set-Content -LiteralPath $settings -Encoding UTF8
    $snapshot = Get-Snapshot
    if (-not $snapshot.ready -and -not $snapshot.kokoroRunning) { Start-Owned 'kokoro' @() }
  }
  'agent' { Start-Owned 'agent' @('-Email', ('"{0}"' -f $email), '-GuiAuth') }
  'stop' { $result = Stop-Owned }
}
@{ snapshot = (Get-Snapshot); result = $result }
'@)
    $ps = [PowerShell]::Create()
    [void]$ps.AddScript($code).AddArgument($root).AddArgument($cache).AddArgument($statePath).AddArgument($powershell).AddArgument($action).AddArgument($Email.Text.Trim()).AddArgument($settingsPath)
    $script:job = @{ PowerShell = $ps; Handle = $ps.BeginInvoke(); Action = $action }
}
function Update-Actions {
    $busy = $script:operation -ne ''
    $snapshot = $script:lastSnapshot
    $Start.IsEnabled = -not $busy -and $null -ne $snapshot -and (-not $snapshot.ready -or $snapshot.agent -eq 'stopped')
    $Stop.IsEnabled = -not $busy -and $null -ne $snapshot -and $snapshot.owned -gt 0
    $Email.IsEnabled = -not $busy
    $Autostart.IsEnabled = -not $busy
    $BusyIndicator.Visibility = if ($busy) { 'Visible' } else { 'Collapsed' }
}
function Refresh-Status {
    if (-not $script:job) { Start-Background 'probe'; return }
    if (-not $script:job.Handle.IsCompleted) { return }
    $job = $script:job; $script:job = $null
    try {
        $output = @($job.PowerShell.EndInvoke($job.Handle))
        if ($job.PowerShell.HadErrors) { throw ($job.PowerShell.Streams.Error | Out-String) }
        $response = $output[-1]; $script:lastSnapshot = $response.snapshot
    } catch {
        $script:waiting = $false; $script:operation = ''
        $Message.Text = 'Não foi possível executar a operação. Confira os processos e os logs.'
        Update-Actions; return
    } finally { $job.PowerShell.Dispose() }
    $ready = $script:lastSnapshot.ready
    $state = $script:lastSnapshot.agent
    $KokoroStatus.Text = if ($ready) { 'Kokoro: disponível' } elseif ($script:lastSnapshot.kokoroRunning) { 'Kokoro: iniciando' } else { 'Kokoro: parado' }
    $AgentStatus.Text = switch ($state) { 'connected' { 'Agente: conectado' } 'processing' { 'Agente: gerando áudio' } 'offline' { 'Agente: sem conexão' } 'connecting' { 'Agente: conectando' } 'unverified' { 'Agente: aguardando verificação' } default { 'Agente: parado' } }
    $KokoroLight.Fill = if ($ready) { '#22C55E' } elseif ($script:lastSnapshot.kokoroRunning) { '#FBBF24' } else { '#F43F5E' }
    $AgentLight.Fill = if ($state -in @('connected','processing')) { '#22C55E' } elseif ($state -in @('connecting','unverified')) { '#FBBF24' } else { '#F43F5E' }
    if ($job.Action -eq 'probe' -and $script:pendingAction) { $action = $script:pendingAction; $script:pendingAction = ''; Start-Background $action; Update-Actions; return }
    if ($script:waiting -and $ready) {
        if ($state -in @('connected','processing')) {
            $script:waiting = $false; $script:operation = ''; $Message.Text = 'Serviços disponíveis.'
        } elseif ($state -eq 'stopped') {
            if ($script:agentLaunched -and [DateTime]::Now -gt $script:agentDeadline) { $script:waiting = $false; $script:operation = ''; $Message.Text = 'O agente encerrou durante a inicialização. Confira os logs em audio-agent\.cache.' }
            elseif (-not $script:agentLaunched) { $script:agentLaunched = $true; $script:agentDeadline = [DateTime]::Now.AddSeconds(10); Start-Background 'agent' }
        }
    }
    if ($script:waiting -and [DateTime]::Now -gt $script:deadline) {
        $script:waiting = $false; $script:operation = ''; $Message.Text = 'Não foi possível confirmar os serviços. Confira os logs em audio-agent\.cache.'
    }
    if ($job.Action -eq 'stop') {
        $script:operation = ''
        $Message.Text = if ($response.result.remaining) { 'Não foi possível encerrar todos os processos iniciados aqui.' } elseif ($ready -or $state -ne 'stopped') { 'Serviços iniciados aqui encerrados; serviços externos continuam ativos.' } else { 'Serviços encerrados.' }
    }
    Update-Actions
    if ($script:startupPending -and -not $script:job) {
        $script:startupPending = $false
        if ($Start.IsEnabled) { $Start.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Button]::ClickEvent)) }
    }
}
$Start.Add_Click({
    if ($script:operation) { return }
    if ($Email.Text.Trim() -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$') { $Message.Text = 'Informe o e-mail da conta.'; return }
    if (-not (Test-Path (Join-Path $root '.venv\.installed')) -or -not (Test-Path (Join-Path $root '.venv\Scripts\python.exe'))) { $Message.Text = 'O ambiente de áudio não está instalado. Execute audio-agent\install.ps1.'; return }
    try {
        $script:waiting = $true; $script:operation = 'start'; $script:agentLaunched = $false; $script:deadline = [DateTime]::Now.AddMinutes(5)
        $Message.Text = 'Iniciando serviços...'; Update-Actions
        if ($script:job) { $script:pendingAction = 'start' } else { Start-Background 'start' }
    } catch { $script:waiting = $false; $script:operation = ''; Update-Actions; $Message.Text = 'Não foi possível iniciar os serviços. Confira os logs em audio-agent\.cache.' }
})
$Stop.Add_Click({
    if ($script:operation) { return }
    $script:operation = 'stop'; $Message.Text = 'Encerrando serviços...'; Update-Actions
    try { if ($script:job) { $script:pendingAction = 'stop' } else { Start-Background 'stop' } } catch { $script:operation = ''; Update-Actions; $Message.Text = 'Não foi possível encerrar os serviços.' }
})
$OpenApp.Add_Click({ try { Start-Process 'https://interview-assistant-weld-one.vercel.app/' } catch { $Message.Text = 'Não foi possível abrir o aplicativo.' } })
$Autostart.IsChecked = ((Get-ItemProperty -Path $runKey -Name 'InterviewAssistant' -ErrorAction SilentlyContinue).InterviewAssistant -eq $runCommand)
$Autostart.Add_Click({
    if ($Autostart.IsChecked -and $Email.Text.Trim() -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$') { $Autostart.IsChecked = $false; $Message.Text = 'Informe o e-mail antes de ativar a inicialização automática.'; return }
    try { if ($Autostart.IsChecked) { @{ email = $Email.Text.Trim() } | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8; Set-ItemProperty -Path $runKey -Name 'InterviewAssistant' -Value $runCommand } else { Remove-ItemProperty -Path $runKey -Name 'InterviewAssistant' -ErrorAction SilentlyContinue } }
    catch { $Message.Text = 'Não foi possível alterar a inicialização com o Windows.' }
})
$timer = [Windows.Threading.DispatcherTimer]::new(); $timer.Interval = [TimeSpan]::FromMilliseconds(500)
$timer.Add_Tick({ try { Refresh-Status } catch { $Message.Text = 'Não foi possível verificar os processos locais.' } }); $timer.Start()
$window.Add_Closing({ if ($script:operation) { $_.Cancel = $true; $Message.Text = 'Aguarde a conclusão da operação.' } })
$window.Add_Closed({ $timer.Stop(); if ($script:job) { $script:job.PowerShell.Stop(); $script:job.PowerShell.Dispose() }; $mutex.ReleaseMutex(); $mutex.Dispose() })
Update-Actions
Refresh-Status
if ($Startup) { $window.Add_Loaded({ $script:startupPending = $true }) }
$window.ShowDialog() | Out-Null
