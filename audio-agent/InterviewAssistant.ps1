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
$script:openWhenReady = $false
$script:autoLaunch = $false
$script:agentLaunched = $false
$script:deadline = [DateTime]::MinValue
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$runCommand = '"{0}" -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "{1}" -Startup' -f $powershell, $PSCommandPath
$created = $false
$mutex = [Threading.Mutex]::new($true, 'Local\InterviewAssistantLauncher', [ref]$created)
if (-not $created) { [System.Windows.MessageBox]::Show('O inicializador já está aberto.', 'InterviewAssistant') | Out-Null; return }

[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Title="InterviewAssistant" Width="440" Height="450" MinWidth="400" MinHeight="430" WindowStartupLocation="CenterScreen" Background="#0D1424" Foreground="#F3F6FF" FontFamily="Segoe UI">
  <Window.Resources>
    <Style TargetType="Button"><Setter Property="Foreground" Value="White"/><Setter Property="Background" Value="#263550"/><Setter Property="BorderThickness" Value="0"/><Setter Property="Padding" Value="14,11"/><Setter Property="Margin" Value="0,4"/><Setter Property="Cursor" Value="Hand"/><Setter Property="Template"><Setter.Value><ControlTemplate TargetType="Button"><Border Background="{TemplateBinding Background}" CornerRadius="9" Padding="{TemplateBinding Padding}"><ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border></ControlTemplate></Setter.Value></Setter></Style>
  </Window.Resources>
  <Grid Margin="28"><Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="Auto"/><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
    <StackPanel><StackPanel Orientation="Horizontal"><Image Name="BrandIcon" Width="34" Height="34" Margin="0,0,10,0"/><TextBlock Text="InterviewAssistant" FontSize="23" FontWeight="SemiBold" Foreground="#F3F6FF"/></StackPanel><TextBlock Text="Serviços de áudio" Foreground="#A9B6CE" Margin="0,4,0,18"/></StackPanel>
    <Border Grid.Row="1" Background="#18243A" CornerRadius="10" Padding="16" Margin="0,0,0,12"><StackPanel><StackPanel Orientation="Horizontal" Margin="0,0,0,8"><Ellipse Name="KokoroLight" Width="10" Height="10" Fill="#FBBF24" Margin="0,0,10,0"/><TextBlock Name="KokoroStatus" Text="Kokoro: verificando…"/></StackPanel><StackPanel Orientation="Horizontal"><Ellipse Name="AgentLight" Width="10" Height="10" Fill="#FBBF24" Margin="0,0,10,0"/><TextBlock Name="AgentStatus" Text="Agente: verificando…"/></StackPanel></StackPanel></Border>
    <StackPanel Grid.Row="2"><TextBlock Text="E-mail da conta" Margin="0,0,0,5"/><TextBox Name="Email" Padding="10" Background="#18243A" Foreground="White" BorderBrush="#52627D" ToolTip="Usado para localizar a sessão segura no Windows"/><TextBlock Name="Message" Foreground="#F6CB72" TextWrapping="Wrap" Margin="0,8,0,0"/></StackPanel>
    <StackPanel Grid.Row="3" VerticalAlignment="Center"><Button Name="Start" Content="Iniciar e abrir aplicativo" Background="#643BFF"/><Button Name="Stop" Content="Encerrar serviços"/></StackPanel>
    <CheckBox Grid.Row="4" Name="Autostart" Content="Iniciar serviços com o Windows" Foreground="#D4DDED" Margin="0,12,0,0"/>
  </Grid>
</Window>
'@
$reader = [System.Xml.XmlNodeReader]::new($xaml)
$window = [Windows.Markup.XamlReader]::Load($reader)
foreach ($name in @('BrandIcon','KokoroStatus','AgentStatus','KokoroLight','AgentLight','Email','Message','Start','Stop','Autostart')) { Set-Variable -Name $name -Value $window.FindName($name) }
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
function Refresh-Status {
    $workers = Get-Workers
    $ready = Test-Kokoro
    $state = Get-AgentState $workers
    $KokoroStatus.Text = if ($ready) { 'Kokoro: disponível' } elseif ($workers.CommandLine -match 'start-kokoro.ps1|kokoro_local:create_app') { 'Kokoro: iniciando' } else { 'Kokoro: parado' }
    $AgentStatus.Text = switch ($state) { 'connected' { 'Agente: conectado' } 'processing' { 'Agente: gerando áudio' } 'offline' { 'Agente: sem conexão' } 'connecting' { 'Agente: conectando' } 'unverified' { 'Agente: aguardando verificação' } default { 'Agente: parado' } }
    $KokoroLight.Fill = if ($ready) { '#22C55E' } elseif ($workers.CommandLine -match 'start-kokoro.ps1|kokoro_local:create_app') { '#FBBF24' } else { '#F43F5E' }
    $AgentLight.Fill = if ($state -in @('connected','processing')) { '#22C55E' } elseif ($state -in @('connecting','unverified')) { '#FBBF24' } else { '#F43F5E' }
    if ($script:waiting -and $ready) {
        if ($state -in @('connected','processing')) {
            $script:waiting = $false; $Message.Text = 'Serviços disponíveis.'
            if ($script:openWhenReady) { $script:openWhenReady = $false; Start-Process 'https://interview-assistant-weld-one.vercel.app/' }
        } elseif ($state -eq 'stopped') {
            if ($script:agentLaunched) { $script:waiting = $false; $Message.Text = 'O agente encerrou durante a inicialização. Confira os logs em audio-agent\.cache.'; return }
            try { Start-Owned 'agent' @('-Email', ('"{0}"' -f $Email.Text.Trim()), '-GuiAuth'); $script:agentLaunched = $true; $Message.Text = 'Conectando o agente. Se necessário, informe a senha no Windows.' }
            catch { $script:waiting = $false; $Message.Text = 'Não foi possível iniciar o agente. Confira os logs em audio-agent\.cache.' }
        } elseif ($state -eq 'offline') { $Message.Text = 'Agente sem conexão. Aguardando nova tentativa.' }
        elseif ($state -eq 'unverified') { $Message.Text = 'Aguardando confirmação do agente. Um agente antigo precisa ser reiniciado para informar seu estado.' }
    }
    if ($script:waiting -and [DateTime]::Now -gt $script:deadline) {
        $script:waiting = $false; $Message.Text = 'Não foi possível confirmar os serviços. Confira os logs em audio-agent\.cache.'
    }
}
$Start.Add_Click({
    if ($script:waiting) { return }
    if ($Email.Text.Trim() -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$') { $Message.Text = 'Informe o e-mail da conta.'; return }
    if (-not (Test-Path (Join-Path $root '.venv\.installed')) -or -not (Test-Path (Join-Path $root '.venv\Scripts\python.exe'))) { $Message.Text = 'O ambiente de áudio não está instalado. Execute audio-agent\install.ps1.'; return }
    try {
        @{ email = $Email.Text.Trim() } | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8
        $workers = Get-Workers
        if (-not (Test-Kokoro) -and -not ($workers.CommandLine -match 'start-kokoro.ps1|kokoro_local:create_app')) { Start-Owned 'kokoro' @() }
        $script:waiting = $true; $script:agentLaunched = $false; $script:openWhenReady = -not $script:autoLaunch; $script:autoLaunch = $false; $script:deadline = [DateTime]::Now.AddMinutes(5)
        $Message.Text = 'Aguardando o Kokoro…'; Refresh-Status
    } catch { $Message.Text = 'Não foi possível iniciar os serviços. Confira os logs em audio-agent\.cache.' }
})
$Stop.Add_Click({
    $script:waiting = $false
    $script:openWhenReady = $false
    try { $result = Stop-Owned } catch { $Message.Text = 'Não foi possível verificar o encerramento. Confira os processos e os logs.'; Refresh-Status; return }
    Refresh-Status
    $Message.Text = if ($result.remaining) { 'Não foi possível encerrar todos os processos iniciados aqui.' } elseif (-not $result.total) { 'Nenhum serviço iniciado por este inicializador foi encontrado.' } elseif ((Test-Kokoro) -or (Get-AgentState (Get-Workers)) -ne 'stopped') { 'Processos iniciados aqui encerrados; serviços externos continuam em execução.' } else { 'Serviços encerrados.' }
})
$Autostart.IsChecked = ((Get-ItemProperty -Path $runKey -Name 'InterviewAssistant' -ErrorAction SilentlyContinue).InterviewAssistant -eq $runCommand)
$Autostart.Add_Click({
    if ($Autostart.IsChecked -and $Email.Text.Trim() -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$') { $Autostart.IsChecked = $false; $Message.Text = 'Informe o e-mail antes de ativar a inicialização automática.'; return }
    try { if ($Autostart.IsChecked) { @{ email = $Email.Text.Trim() } | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8; Set-ItemProperty -Path $runKey -Name 'InterviewAssistant' -Value $runCommand } else { Remove-ItemProperty -Path $runKey -Name 'InterviewAssistant' -ErrorAction SilentlyContinue } }
    catch { $Message.Text = 'Não foi possível alterar a inicialização com o Windows.' }
})
$timer = [Windows.Threading.DispatcherTimer]::new(); $timer.Interval = [TimeSpan]::FromSeconds(3)
$timer.Add_Tick({ try { Refresh-Status } catch { $Message.Text = 'Não foi possível verificar os processos locais.' } }); $timer.Start()
$window.Add_Closed({ $timer.Stop(); $mutex.ReleaseMutex(); $mutex.Dispose() })
Refresh-Status
if ($Startup) { $window.Add_Loaded({ $script:autoLaunch = $true; $Start.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Button]::ClickEvent)); $script:autoLaunch = $false }) }
$window.ShowDialog() | Out-Null
