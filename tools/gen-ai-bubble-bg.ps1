# Generate the user-message bubble background for the AI chat sheet:
# a diagonal violet gradient (8B5CF6 -> 6D28D9) stretched to the bubble size.
# Vapor mode has no CSS gradient, so the bubble background is a pre-rendered
# image (same approach as the hero cards). Canvas 240x240. Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-ai-bubble-bg.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$out = Join-Path $PSScriptRoot '..\static\ai\bubble-me-bg.png'
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

$W = 240
$H = 240

$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

$rect = New-Object System.Drawing.RectangleF(0, 0, $W, $H)
$c1 = [System.Drawing.ColorTranslator]::FromHtml('#8B5CF6')
$c2 = [System.Drawing.ColorTranslator]::FromHtml('#6D28D9')
$brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal)
$g.FillRectangle($brush, $rect)
$brush.Dispose()

$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
Write-Host "OK $out"
