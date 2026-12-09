# Generate the menu icons on the Config page as flat rounded PNGs (transparent bg).
# Emojis render inconsistently across Android devices, so each glyph is pre-drawn.
# Canvas 96x96 = ~5x of the 20px display size. Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-menu-icons.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\mine'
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

function Fill-Ellipse($g, [string]$color, [float]$x, [float]$y, [float]$w, [float]$h) {
    $b = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($color))
    $g.FillEllipse($b, $x, $y, $w, $h)
    $b.Dispose()
}

function Draw-Stroke($g, [string]$color, [float]$width, [float]$x1, [float]$y1, [float]$x2, [float]$y2) {
    $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml($color), $width)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($pen, $x1, $y1, $x2, $y2)
    $pen.Dispose()
}

# 1) backup = down arrow into tray, amber
$c = New-IconCanvas
Fill-RoundRect $c.G '#FF9F43' 42 16 12 26 6
$tri = New-Object 'System.Drawing.PointF[]' 3
$tri[0] = New-Object System.Drawing.PointF(30, 36)
$tri[1] = New-Object System.Drawing.PointF(66, 36)
$tri[2] = New-Object System.Drawing.PointF(48, 60)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#FF9F43'))
$c.G.FillPolygon($brush, $tri)
$brush.Dispose()
Fill-RoundRect $c.G '#FF9F43' 22 74 52 10 5
Save-Icon $c (Join-Path $outDir 'icon-backup.png')

# 2) restore = circular arrow, blue
$c = New-IconCanvas
$cx = 48.0
$cy = 50.0
$r = 24.0
$pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#5B8DEF'), 8)
$pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$c.G.DrawArc($pen, [float]($cx - $r), [float]($cy - $r), [float](2 * $r), [float](2 * $r), [float]60, [float]280)
$pen.Dispose()
$endRad = 340.0 * [Math]::PI / 180.0
$ex = $cx + $r * [Math]::Cos($endRad)
$ey = $cy + $r * [Math]::Sin($endRad)
$tx = -[Math]::Sin($endRad)
$ty = [Math]::Cos($endRad)
$px = -$ty
$py = $tx
$head = New-Object 'System.Drawing.PointF[]' 3
$head[0] = New-Object System.Drawing.PointF([float]($ex + $tx * 11), [float]($ey + $ty * 11))
$head[1] = New-Object System.Drawing.PointF([float]($ex - $tx * 2 + $px * 9), [float]($ey - $ty * 2 + $py * 9))
$head[2] = New-Object System.Drawing.PointF([float]($ex - $tx * 2 - $px * 9), [float]($ey - $ty * 2 - $py * 9))
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#5B8DEF'))
$c.G.FillPolygon($brush, $head)
$brush.Dispose()
Save-Icon $c (Join-Path $outDir 'icon-restore.png')

# 3) export = up arrow over a tray, green
$c = New-IconCanvas
Fill-RoundRect $c.G '#2BC48A' 42 34 12 28 6
$tri = New-Object 'System.Drawing.PointF[]' 3
$tri[0] = New-Object System.Drawing.PointF(30, 38)
$tri[1] = New-Object System.Drawing.PointF(66, 38)
$tri[2] = New-Object System.Drawing.PointF(48, 14)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#2BC48A'))
$c.G.FillPolygon($brush, $tri)
$brush.Dispose()
Fill-RoundRect $c.G '#2BC48A' 22 72 52 10 5
Save-Icon $c (Join-Path $outDir 'icon-export.png')

# 2) clear data = trash bin, red
$c = New-IconCanvas
Fill-RoundRect $c.G '#F25555' 38 14 20 8 4
Fill-RoundRect $c.G '#F25555' 22 22 52 8 4
Fill-RoundRect $c.G '#F25555' 30 36 36 46 8
Fill-RoundRect $c.G '#FFE4E9' 42 48 4 22 2
Fill-RoundRect $c.G '#FFE4E9' 50 48 4 22 2
Save-Icon $c (Join-Path $outDir 'icon-trash.png')

# 3) about = info circle with knocked-out i, violet
$c = New-IconCanvas
Fill-Ellipse $c.G '#8B5CF6' 14 14 68 68
Fill-Ellipse $c.G '#F1E9FF' 41 24 14 14
Fill-RoundRect $c.G '#F1E9FF' 42 46 12 24 6
Save-Icon $c (Join-Path $outDir 'icon-about.png')

