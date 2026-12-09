# Generate 3 candidate icons for the AI floating ball (56px display, baked-in gradient ball):
#   1 icon-ai-float-1.png = sparkle cluster (Gemini-style assistant)
#   2 icon-ai-float-2.png = sparkle + orbit ring (smart motion)
#   3 icon-ai-float-3.png = friendly robot head (companion)
# Canvas 192x192. Keep this file ASCII-only (PS5.1 misreads BOM-less UTF-8 CJK comments). Run:
#   powershell -ExecutionPolicy Bypass -File tools/gen-ai-float-icons.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\ai'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-Canvas([int]$size, [int]$h) {
    if ($h -eq 0) { $h = $size }
    $bmp = New-Object System.Drawing.Bitmap($size, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    return @{ Bmp = $bmp; G = $g; Size = $size }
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

function Fill-BaseBall($c) {
    $rect = New-Object System.Drawing.Rectangle(0, 0, $c.Size, $c.Size)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect,
        [System.Drawing.ColorTranslator]::FromHtml('#A78BFA'),
        [System.Drawing.ColorTranslator]::FromHtml('#6D28D9'), 45)
    $c.G.FillEllipse($brush, 0, 0, $c.Size, $c.Size)
    $brush.Dispose()
    # soft top-left gloss for a 3D ball feel
    $gloss = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(30, 255, 255, 255))
    $c.G.FillEllipse($gloss, -26, -30, 132, 132)
    $gloss.Dispose()
}

function Get-SolidBrush([string]$color) {
    return New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($color))
}

function Get-AlphaBrush([int]$alpha, [int]$r, [int]$g, [int]$b) {
    return New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb($alpha, $r, $g, $b))
}

# Gemini-style four-point star: cardinal tips joined by concave cubic beziers
function Get-SparklePath([float]$cx, [float]$cy, [float]$r) {
    $k = $r * 0.20
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $p.AddBezier($cx, ($cy - $r), ($cx + $k), ($cy - $k), ($cx + $k), ($cy - $k), ($cx + $r), $cy)
    $p.AddBezier(($cx + $r), $cy, ($cx + $k), ($cy + $k), ($cx + $k), ($cy + $k), $cx, ($cy + $r))
    $p.AddBezier($cx, ($cy + $r), ($cx - $k), ($cy + $k), ($cx - $k), ($cy + $k), ($cx - $r), $cy)
    $p.AddBezier(($cx - $r), $cy, ($cx - $k), ($cy - $k), ($cx - $k), ($cy - $k), $cx, ($cy - $r))
    return $p
}

function Fill-WhiteSparkle($c, [float]$cx, [float]$cy, [float]$r) {
    $p = Get-SparklePath $cx $cy $r
    $b = Get-SolidBrush '#FFFFFF'
    $c.G.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
}

function Fill-AlphaSparkle($c, [int]$alpha, [float]$cx, [float]$cy, [float]$r) {
    $p = Get-SparklePath $cx $cy $r
    $b = Get-AlphaBrush $alpha 255 255 255
    $c.G.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
}

function Draw-AlphaStroke($c, [int]$alpha, [float]$width, [float]$x1, [float]$y1, [float]$x2, [float]$y2) {
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb($alpha, 255, 255, 255), $width)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $c.G.DrawLine($pen, $x1, $y1, $x2, $y2)
    $pen.Dispose()
}

function Fill-RoundRectAlpha($c, [float]$x, [float]$y, [float]$w, [float]$h, [float]$r, [int]$alpha) {
    $p = New-RoundRectPath $x $y $w $h $r
    $b = Get-AlphaBrush $alpha 255 255 255
    $c.G.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
}

# --- 1: sparkle cluster (Gemini-style assistant) ---
$c = New-Canvas 192
Fill-BaseBall $c
Fill-WhiteSparkle $c 94 96 50
Fill-AlphaSparkle $c 235 142 62 17
Fill-AlphaSparkle $c 180 54 138 12
Save-Icon $c (Join-Path $outDir 'icon-ai-float-1.png')

# --- 2: cute lowercase "ai" wordmark + orbit ring ---
$c = New-Canvas 192
Fill-BaseBall $c
# tilted orbit ring behind the wordmark
$c.G.TranslateTransform(96, 100)
$c.G.RotateTransform(-22)
$orbitPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(150, 255, 255, 255), 6)
$c.G.DrawEllipse($orbitPen, -84, -30, 168, 60)
$orbitPen.Dispose()
$c.G.ResetTransform()
# chunky rounded lowercase "ai" (hand-drawn: circle bowl + capsule strokes)
$aiPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 255, 255), 13)
$aiPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$aiPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
# a: bowl (ring)
$c.G.DrawEllipse($aiPen, 70, 86, 28, 28)
# a: right stem
$c.G.DrawLine($aiPen, 98, 84, 98, 114)
# i: stem
$c.G.DrawLine($aiPen, 122, 90, 122, 114)
$aiPen.Dispose()
# i: dot (cute round head)
$aiDot = Get-SolidBrush '#FFFFFF'
$c.G.FillEllipse($aiDot, 115, 68, 14, 14)
$aiDot.Dispose()
# companion sparkles
Fill-AlphaSparkle $c 235 152 56 15
Fill-AlphaSparkle $c 170 50 142 10
Save-Icon $c (Join-Path $outDir 'icon-ai-float-2.png')

# --- 3: friendly robot head (companion) ---
$c = New-Canvas 192
Fill-BaseBall $c
# antenna
Draw-AlphaStroke $c 235 6 96 44 96 64
$tip = Get-AlphaBrush 255 255 255 255
$c.G.FillEllipse($tip, 88, 32, 16, 16)
$tip.Dispose()
# side ears
Fill-RoundRectAlpha $c 42 82 10 26 5 200
Fill-RoundRectAlpha $c 140 82 10 26 5 200
# face
$facePath = New-RoundRectPath 54 62 84 68 20
$faceBrush = Get-SolidBrush '#FFFFFF'
$c.G.FillPath($faceBrush, $facePath)
$faceBrush.Dispose()
$facePath.Dispose()
# eyes: vertical violet pills
$eye = Get-SolidBrush '#6D28D9'
$c.G.FillEllipse($eye, 76, 88, 11, 16)
$c.G.FillEllipse($eye, 105, 88, 11, 16)
$eye.Dispose()
# mouth
$mouthPath = New-RoundRectPath 84 116 24 6 3
$mouthBrush = Get-SolidBrush '#C9C2F5'
$c.G.FillPath($mouthBrush, $mouthPath)
$mouthBrush.Dispose()
$mouthPath.Dispose()
# tiny sparkle accent top-right
Fill-AlphaSparkle $c 210 154 44 12
Save-Icon $c (Join-Path $outDir 'icon-ai-float-3.png')

# --- 4: collapsed ear tab (20x48 display, 40x96 canvas) ---
# small rounded pill (10px display radius) with centered small sparkle
$e = New-Canvas 40 96
$earRect = New-Object System.Drawing.Rectangle(0, 0, 40, 96)
$earBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($earRect,
    [System.Drawing.ColorTranslator]::FromHtml('#A78BFA'),
    [System.Drawing.ColorTranslator]::FromHtml('#6D28D9'), 45)
$earPath = New-RoundRectPath 0 0 40 96 20
$e.G.FillPath($earBrush, $earPath)
$earBrush.Dispose()
$earPath.Dispose()
Fill-WhiteSparkle $e 20 48 12
Save-Icon $e (Join-Path $outDir 'icon-ai-float-ear.png')
