# Generate the chat send icon: chunky white up-arrow with rounded caps/joins on
# transparent bg, placed inside the blue round button (20px display, 96px canvas).
# Keep this file ASCII-only (PS5.1 misreads BOM-less UTF-8). Run:
#   powershell -ExecutionPolicy Bypass -File tools/gen-send-icon.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\ai'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$bmp = New-Object System.Drawing.Bitmap(96, 96)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

# chunky up-arrow: rounded chevron head + shaft, drawn as round-cap strokes
$arrowPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 255, 255), 15)
$arrowPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$arrowPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$arrowPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

# chevron head: left arm down -> apex -> right arm down
$head = New-Object 'System.Drawing.PointF[]' 3
$head[0] = New-Object System.Drawing.PointF([float]26, [float]52)
$head[1] = New-Object System.Drawing.PointF([float]48, [float]26)
$head[2] = New-Object System.Drawing.PointF([float]70, [float]52)
$g.DrawLines($arrowPen, $head)

# shaft: from apex area down to baseline
$g.DrawLine($arrowPen, [float]48, [float]30, [float]48, [float]76)

$arrowPen.Dispose()

$g.Dispose()
$bmp.Save((Join-Path $outDir 'icon-send.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Host "OK $outDir\icon-send.png"
