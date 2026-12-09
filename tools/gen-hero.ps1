# Generate the hero-card gradient used by home / report / config.
# Vapor mode has no CSS gradient, so the card background is a pre-rendered image.
# Canvas 716x352 = 2x of the 358x176 display card. Diagonal violet gradient
# with a soft light sweep, matching the reference theme.
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-hero.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$out = Join-Path $PSScriptRoot '..\static\home\hero-bg.png'
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

$W = 716
$H = 352

$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

# Base diagonal gradient: light violet (top-left) -> deep violet (bottom-right)
$rect = New-Object System.Drawing.RectangleF(0, 0, $W, $H)
$c1 = [System.Drawing.ColorTranslator]::FromHtml('#8B5CF6')
$c2 = [System.Drawing.ColorTranslator]::FromHtml('#6D28D9')
$brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal)
$g.FillRectangle($brush, $rect)
$brush.Dispose()

# Soft light sweep across the upper-left corner for depth
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow.AddEllipse([float](-220), [float](-260), [float]760, [float]520)
$pgb = New-Object System.Drawing.Drawing2D.PathGradientBrush($glow)
$pgb.CenterColor = [System.Drawing.Color]::FromArgb(34, 255, 255, 255)
$pgb.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 255, 255, 255))
$g.FillPath($pgb, $glow)
$pgb.Dispose()
$glow.Dispose()

$g.Dispose()
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Host "OK $out"
