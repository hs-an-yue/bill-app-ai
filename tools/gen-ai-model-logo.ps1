# Generate the AI model config page emblem (empty-state hero icon), two candidates:
#   A icon-ai-model-logo.png   = AI chip with pins + center sparkle (model semantics)
#   B icon-ai-model-logo-b.png = big sparkle with orbit ring (intelligence semantics)
# NOTE: keep this file ASCII-only. Windows PowerShell 5.1 reads BOM-less .ps1 as ANSI,
# and CJK comments get mangled into broken parsing (this actually bit us once).
# Canvas 264x264 = 3x of the 88px display size. Run:
#   powershell -ExecutionPolicy Bypass -File tools/gen-ai-model-logo.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\ai'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-Canvas([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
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

# Violet gradient circle base (same purple family as the AI accent #7B5CF5)
function Fill-BaseCircle($c) {
    $rect = New-Object System.Drawing.Rectangle(0, 0, $c.Size, $c.Size)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect,
        [System.Drawing.ColorTranslator]::FromHtml('#A78BFA'),
        [System.Drawing.ColorTranslator]::FromHtml('#6D28D9'), 45)
    $c.G.FillEllipse($brush, 0, 0, $c.Size, $c.Size)
    $brush.Dispose()
}

function Get-SolidBrush([string]$color) {
    return New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($color))
}

function Get-AlphaBrush([int]$alpha, [int]$r, [int]$g, [int]$b) {
    return New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb($alpha, $r, $g, $b))
}

# Gemini-style four-point star: cardinal tips joined by concave cubic beziers
function Get-SparklePath([float]$cx, [float]$cy, [float]$r) {
    $k = $r * 0.18
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $p.AddBezier($cx, ($cy - $r), ($cx + $k), ($cy - $k), ($cx + $k), ($cy - $k), ($cx + $r), $cy)
    $p.AddBezier(($cx + $r), $cy, ($cx + $k), ($cy + $k), ($cx + $k), ($cy + $k), $cx, ($cy + $r))
    $p.AddBezier($cx, ($cy + $r), ($cx - $k), ($cy + $k), ($cx - $k), ($cy + $k), ($cx - $r), $cy)
    $p.AddBezier(($cx - $r), $cy, ($cx - $k), ($cy - $k), ($cx - $k), ($cy - $k), $cx, ($cy - $r))
    return $p
}

function Fill-Sparkle($c, [string]$color, [float]$cx, [float]$cy, [float]$r) {
    $p = Get-SparklePath $cx $cy $r
    $b = Get-SolidBrush $color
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

# --- A: AI chip + sparkle (model semantics) ---
$c = New-Canvas 264
Fill-BaseCircle $c
$chipPath = New-RoundRectPath 78 78 108 108 26
$chipFill = Get-AlphaBrush 46 255 255 255
$c.G.FillPath($chipFill, $chipPath)
$chipFill.Dispose()
$chipPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(225, 255, 255, 255), 7)
$c.G.DrawPath($chipPen, $chipPath)
$chipPen.Dispose()
$chipPath.Dispose()
# pins: 3 round stubs on each side
$pins = @(102, 132, 162)
foreach ($x in $pins) {
    Draw-AlphaStroke $c 235 7 $x 60 $x 76
    Draw-AlphaStroke $c 235 7 $x 188 $x 204
}
foreach ($y in $pins) {
    Draw-AlphaStroke $c 235 7 60 $y 76 $y
    Draw-AlphaStroke $c 235 7 188 $y 204 $y
}
Fill-Sparkle $c '#FFFFFF' 132 132 32
Fill-AlphaSparkle $c 210 202 66 13
Fill-AlphaSparkle $c 170 62 198 9
Save-Icon $c (Join-Path $outDir 'icon-ai-model-logo.png')

# --- B: big sparkle + orbit ring (intelligence semantics) ---
$c = New-Canvas 264
Fill-BaseCircle $c
$c.G.TranslateTransform(132, 136)
$c.G.RotateTransform(-22)
$orbitPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(140, 255, 255, 255), 6)
$c.G.DrawEllipse($orbitPen, -108, -42, 216, 84)
$orbitPen.Dispose()
$c.G.ResetTransform()
Fill-Sparkle $c '#FFFFFF' 132 128 56
Fill-AlphaSparkle $c 230 208 88 15
Fill-AlphaSparkle $c 170 60 194 9
Save-Icon $c (Join-Path $outDir 'icon-ai-model-logo-b.png')
