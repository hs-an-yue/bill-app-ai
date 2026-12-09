# Generate 3 candidates for the AI floating ball with the Chinese character ZHANG (?):
#   zh1 icon-ai-float-zh1.png = tilted white glyph with soft shadow
#   zh2 icon-ai-float-zh2.png = glyph + companion sparkles (keeps an AI hint)
#   zh3 icon-ai-float-zh3.png = glyph + tilted orbit ring (matches the ai-ball language)
# Canvas 192x192 = 56px display ball at ~3.4x. Font: rounded CJK fonts first (YouYuan),
# fall back to Microsoft YaHei / SimHei. Keep this file ASCII-only (PS5.1 encoding issue).
#   powershell -ExecutionPolicy Bypass -File tools/gen-ai-zhang-ball.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\ai'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-Canvas([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    return @{ Bmp = $bmp; G = $g; Size = $size }
}

function Save-Icon($c, [string]$out) {
    $c.G.Dispose()
    $c.Bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    $c.Bmp.Dispose()
    Write-Host "OK $out"
}

function Fill-BaseBall($c) {
    $rect = New-Object System.Drawing.Rectangle(0, 0, $c.Size, $c.Size)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect,
        [System.Drawing.ColorTranslator]::FromHtml('#A78BFA'),
        [System.Drawing.ColorTranslator]::FromHtml('#6D28D9'), 45)
    $c.G.FillEllipse($brush, 0, 0, $c.Size, $c.Size)
    $brush.Dispose()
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

# Pick the roundest available CJK font: YouYuan -> MS YaHei -> SimHei
function Get-ZhFont([int]$sizePx) {
    $names = @('YouYuan', 'Microsoft YaHei UI', 'Microsoft YaHei', 'SimHei')
    foreach ($n in $names) {
        try {
            $fam = New-Object System.Drawing.FontFamily($n)
            return New-Object System.Drawing.Font($fam, $sizePx, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
        } catch {
            # family not installed, try next
        }
    }
    return New-Object System.Drawing.Font('Arial', $sizePx, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
}

# Draw the ZHANG glyph centered on the ball with a slight playful tilt and soft shadow
function Draw-ZhGlyph($c, [int]$tilt) {
    # ZHANG char via codepoint U+8D26, keeps this file pure ASCII
    $zh = [string][char]0x8D26
    $font = Get-ZhFont 100
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = [System.Drawing.StringAlignment]::Center
    $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
    $c.G.TranslateTransform(96, 100)
    $c.G.RotateTransform($tilt)
    # soft drop shadow for depth
    $shadow = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(90, 60, 32, 140))
    $c.G.DrawString($zh, $font, $shadow, 3, 5, $fmt)
    # main glyph
    $white = Get-SolidBrush '#FFFFFF'
    $c.G.DrawString($zh, $font, $white, 0, 0, $fmt)
    $white.Dispose()
    $shadow.Dispose()
    $c.G.ResetTransform()
    $font.Dispose()
    $fmt.Dispose()
}

# --- zh1: tilted glyph + shadow ---
$c = New-Canvas 192
Fill-BaseBall $c
Draw-ZhGlyph $c -8
Save-Icon $c (Join-Path $outDir 'icon-ai-float-zh1.png')

# --- zh2: glyph + companion sparkles ---
$c = New-Canvas 192
Fill-BaseBall $c
Draw-ZhGlyph $c -8
Fill-AlphaSparkle $c 235 150 56 16
Fill-AlphaSparkle $c 170 50 142 10
Save-Icon $c (Join-Path $outDir 'icon-ai-float-zh2.png')

# --- zh3: glyph + tilted orbit ring ---
$c = New-Canvas 192
Fill-BaseBall $c
$c.G.TranslateTransform(96, 100)
$c.G.RotateTransform(-22)
$orbitPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(150, 255, 255, 255), 6)
$c.G.DrawEllipse($orbitPen, -84, -30, 168, 60)
$orbitPen.Dispose()
$c.G.ResetTransform()
Draw-ZhGlyph $c -8
Fill-AlphaSparkle $c 210 152 52 13
Save-Icon $c (Join-Path $outDir 'icon-ai-float-zh3.png')
