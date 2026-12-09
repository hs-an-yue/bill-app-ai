# Generate the 4 AI-feature row icons for the AI model config page, flat style
# (same family as gen-menu-icons.ps1 / gen-mode-icons.ps1). Canvas 96x96. Run:
#   powershell -ExecutionPolicy Bypass -File tools/gen-ai-feature-icons.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\ai'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-IconCanvas {
    $bmp = New-Object System.Drawing.Bitmap(96, 96)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    return @{ Bmp = $bmp; G = $g }
}

function Save-Icon($c, [string]$out) {
    $c.G.Dispose()
    $c.Bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    $c.Bmp.Dispose()
    Write-Host "OK $out"
}

function New-RoundRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $p.AddArc($x, $y, $d, $d, 180, 90)
    $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $p.CloseFigure()
    return $p
}

function Fill-RoundRect($g, [string]$color, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $p = New-RoundRectPath $x $y $w $h $r
    $b = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($color))
    $g.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
}

function Draw-Stroke($g, [string]$color, [float]$width, [float]$x1, [float]$y1, [float]$x2, [float]$y2) {
    $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml($color), $width)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($pen, $x1, $y1, $x2, $y2)
    $pen.Dispose()
}

function Fill-Ellipse($g, [string]$color, [float]$x, [float]$y, [float]$w, [float]$h) {
    $b = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($color))
    $g.FillEllipse($b, $x, $y, $w, $h)
    $b.Dispose()
}

# 1) receipt = paper sheet with text lines, green
$c = New-IconCanvas
Fill-RoundRect $c.G '#2BC48A' 24 14 48 68 8
Draw-Stroke $c.G '#E1F8EC' 7 36 32 60 32
Draw-Stroke $c.G '#E1F8EC' 7 36 48 60 48
Draw-Stroke $c.G '#E1F8EC' 7 36 64 52 64
Save-Icon $c (Join-Path $outDir 'icon-ai-recognize.png')

# 2) chart = three rounded bars, theme blue
$c = New-IconCanvas
Fill-RoundRect $c.G '#6D3AF0' 20 52 14 26 6
Fill-RoundRect $c.G '#6D3AF0' 41 36 14 42 6
Fill-RoundRect $c.G '#C4B2F7' 62 22 14 56 6
Save-Icon $c (Join-Path $outDir 'icon-ai-analysis.png')

# 3) chat = speech bubble with tail, violet
$c = New-IconCanvas
Fill-RoundRect $c.G '#8B5CF6' 14 22 68 48 14
$tri = New-Object 'System.Drawing.PointF[]' 3
$tri[0] = New-Object System.Drawing.PointF(34, 66)
$tri[1] = New-Object System.Drawing.PointF(52, 66)
$tri[2] = New-Object System.Drawing.PointF(34, 84)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#8B5CF6'))
$c.G.FillPolygon($brush, $tri)
$brush.Dispose()
Fill-Ellipse $c.G '#F1E9FF' 30 42 9 9
Fill-Ellipse $c.G '#F1E9FF' 44 42 9 9
Fill-Ellipse $c.G '#F1E9FF' 58 42 9 9
Save-Icon $c (Join-Path $outDir 'icon-ai-chat.png')

# 4) advice = lightbulb with base lines, amber
$c = New-IconCanvas
Fill-Ellipse $c.G '#FF9F43' 24 12 48 48
Fill-RoundRect $c.G '#FF9F43' 38 56 20 10 4
Fill-RoundRect $c.G '#FF9F43' 40 70 16 12 4
Draw-Stroke $c.G '#FFF2DE' 5 40 74 56 74
Draw-Stroke $c.G '#FFF2DE' 5 40 80 56 80
Save-Icon $c (Join-Path $outDir 'icon-ai-advice.png')
