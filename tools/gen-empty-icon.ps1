# Generate the home "no records today" empty-state glyph: a soft receipt
# outline in lavender, 96x96 transparent PNG (3x of the 32px display size).
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-empty-icon.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\home'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$bmp = New-Object System.Drawing.Bitmap(96, 96)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

$col = [System.Drawing.ColorTranslator]::FromHtml('#C9C3E4')
$pen = New-Object System.Drawing.Pen($col, 6)
$pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

# Receipt body with a zigzag bottom edge
$pts = New-Object 'System.Drawing.PointF[]' 8
$pts[0] = New-Object System.Drawing.PointF(28, 16)
$pts[1] = New-Object System.Drawing.PointF(68, 16)
$pts[2] = New-Object System.Drawing.PointF(68, 80)
$pts[3] = New-Object System.Drawing.PointF(58, 72)
$pts[4] = New-Object System.Drawing.PointF(48, 80)
$pts[5] = New-Object System.Drawing.PointF(38, 72)
$pts[6] = New-Object System.Drawing.PointF(28, 80)
$pts[7] = New-Object System.Drawing.PointF(28, 16)
$g.DrawLines($pen, $pts)

# Two short text lines inside
$g.DrawLine($pen, [float]38, [float]34, [float]58, [float]34)
$g.DrawLine($pen, [float]38, [float]46, [float]52, [float]46)

$pen.Dispose()
$g.Dispose()
$out = Join-Path $outDir 'icon-empty.png'
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Host "OK $out"
