Add-Type -AssemblyName PresentationCore
$visual = [Windows.Media.DrawingVisual]::new()
$dc = $visual.RenderOpen()
$gradient = [Windows.Media.LinearGradientBrush]::new([Windows.Media.Color]::FromRgb(124,92,255), [Windows.Media.Color]::FromRgb(61,139,255), 45)
$dc.DrawRoundedRectangle($gradient, $null, [Windows.Rect]::new(0,0,256,256), 75, 75)
$pen = [Windows.Media.Pen]::new([Windows.Media.Brushes]::White, 10)
$pen.StartLineCap = $pen.EndLineCap = [Windows.Media.PenLineCap]::Round
$pen.LineJoin = [Windows.Media.PenLineJoin]::Round
$shape = [Windows.Media.Geometry]::Parse('M75,61 L181,61 Q208,61 208,88 L208,139 Q208,165 181,165 L135,165 L97,195 L97,165 L75,165 Q48,165 48,139 L48,88 Q48,61 75,61 Z')
$dc.DrawGeometry($null, $pen, $shape)
foreach ($line in @(@(88,109,133),@(115,88,155),@(141,101,141),@(168,85,157),@(195,109,133))) {
  $dc.DrawLine($pen, [Windows.Point]::new($line[0],$line[1]), [Windows.Point]::new($line[0],$line[2]))
}
$dc.Close()
$bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new(256,256,96,96,[Windows.Media.PixelFormats]::Pbgra32)
$bitmap.Render($visual)
$encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
$encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
$stream = [IO.MemoryStream]::new(); $encoder.Save($stream); $png = $stream.ToArray(); $stream.Dispose()
$output = [IO.File]::Create((Join-Path $PSScriptRoot 'interview-assistant.ico'))
$writer = [IO.BinaryWriter]::new($output)
$writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]1)
$writer.Write([byte]0); $writer.Write([byte]0); $writer.Write([byte]0); $writer.Write([byte]0)
$writer.Write([uint16]1); $writer.Write([uint16]32); $writer.Write([uint32]$png.Length); $writer.Write([uint32]22); $writer.Write($png)
$writer.Dispose()
