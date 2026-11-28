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
foreach ($name in @('BrandIcon','KokoroStatus','AgentStatus','KokoroLight','AgentLight','Email','Message','Start','Stop','Autostart')) {
    if (-not $window.FindName($name)) { throw "Controle ausente: $name" }
}
$window.Close()
Write-Output 'Sintaxe PowerShell e controles WPF válidos.'
