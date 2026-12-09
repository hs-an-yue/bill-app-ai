# Generate the record-page meta icons (calendar / note pencil) as violet line
# PNGs on transparent bg. 96x96 = 6x of the 16px display size. Emoji are not
# allowed as UI icons: rendering varies across Android devices.
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-record-icons.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\record'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$VIOLET = '#6D3AF0'

function New-Canvas {
    $bmp = New-Object System.Drawing.Bitmap(96, 96)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)
    return @{ Bmp = $bmp; G = $g }
}

function Save-Icon($c, [string]$out) {
    $c.G.Dispose()
    $c.Bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    $c.Bmp.Dispose()
    Write-Host "OK $out"
}

function New-Pen([string]$color, [float]$w) {
    $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml($color), $w)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    return $pen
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

# Calendar: rounded frame + header rule + two hanger pins
$c = New-Canvas
$pen = New-Pen $VIOLET 7
$frame = New-RoundRectPath 16 22 64 60 12
$c.G.DrawPath($pen, $frame)
$frame.Dispose()
$c.G.DrawLine($pen, [float]16, [float]40, [float]80, [float]40)
$c.G.DrawLine($pen, [float]34, [float]14, [float]34, [float]28)
$c.G.DrawLine($pen, [float]62, [float]14, [float]62, [float]28)
# One date dot
$b = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($VIOLET))
$c.G.FillEllipse($b, [float]42, [float]52, [float]12, [float]12)
$b.Dispose()
$pen.Dispose()
Save-Icon $c (Join-Path $outDir 'icon-calendar.png')

# Note: diagonal pencil, filled violet with a round tip
$c = New-Canvas
$g = $c.G
$g.TranslateTransform(48, 48)
$g.RotateTransform(-45)
$body = New-RoundRectPath -30 -11 56 22 8
$b = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($VIOLET))
$g.FillPath($b, $body)
$body.Dispose()
$tip = New-Object 'System.Drawing.PointF[]' 3
$tip[0] = New-Object System.Drawing.PointF(-30, -12)
$tip[1] = New-Object System.Drawing.PointF(-30, 12)
$tip[2] = New-Object System.Drawing.PointF(-46, 0)
$g.FillPolygon($b, $tip)
$b.Dispose()
# Eraser divider band in white
$band = New-RoundRectPath 16 -11 10 22 4
$w = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$g.FillPath($w, $band)
$w.Dispose()
$band.Dispose()
$g.ResetTransform()
Save-Icon $c (Join-Path $outDir 'icon-note.png')
