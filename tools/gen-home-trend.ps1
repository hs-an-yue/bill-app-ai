# Generate the hero-card trend line (white, on the blue card) in two variants:
# trend-up for a positive monthly balance, trend-down for a negative one.
# CSS gradient/SVG are unsupported in vapor mode, so the curves are pre-rendered.
# Canvas 258x102 = 3x of the 86x34 display size.
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-home-trend.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\home'

function New-TrendPng {
    param([string]$Out, [double[]]$Points)
    $W = 258; $H = 102; $Pad = 12
    $bmp = New-Object System.Drawing.Bitmap($W, $H)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $n = $Points.Count
    $pts = New-Object 'System.Drawing.PointF[]' $n
    for ($i = 0; $i -lt $n; $i++) {
        $x = [float]($W * $i / ($n - 1))
        $y = [float]($Pad + ($H - 2 * $Pad) * $Points[$i])
        $pts[$i] = New-Object System.Drawing.PointF($x, $y)
    }
    # White line with a little transparency so it sits softly on the gradient card
    $col = [System.Drawing.Color]::FromArgb(235, 255, 255, 255)
    $pen = New-Object System.Drawing.Pen($col, [float]7)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $g.DrawCurve($pen, $pts, 0, $n - 1, 0.9) | Out-Null
    $pen.Dispose()
    $g.Dispose()
    $bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "OK $Out"
}

# 0 = top edge, 1 = bottom edge. Clear overall slope; waves keep it hand-drawn.
New-TrendPng -Out (Join-Path $outDir 'trend-up.png') -Points @(0.92, 0.70, 0.80, 0.44, 0.52, 0.16, 0.08)
New-TrendPng -Out (Join-Path $outDir 'trend-down.png') -Points @(0.08, 0.30, 0.20, 0.56, 0.48, 0.84, 0.92)
