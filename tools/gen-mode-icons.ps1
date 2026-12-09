# Generate the 2 mode icons on the Mine page (standard / AI mode cards) as flat PNGs (transparent bg).
# Same flat style as gen-menu-icons.ps1. Canvas 96x96 = ~6x of the 16px display size. Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-mode-icons.ps1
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

function Fill-Sparkle($g, [string]$color, [float]$cx, [float]$cy, [float]$r) {
    # Four-pointed star: long tips on both axes, pinched waist at r/3.2 on the diagonals
    $w = $r / 3.2
    $pts = New-Object 'System.Drawing.PointF[]' 8
    $pts[0] = New-Object System.Drawing.PointF($cx, ($cy - $r))
    $pts[1] = New-Object System.Drawing.PointF(($cx + $w), ($cy - $w))
    $pts[2] = New-Object System.Drawing.PointF(($cx + $r), $cy)
    $pts[3] = New-Object System.Drawing.PointF(($cx + $w), ($cy + $w))
    $pts[4] = New-Object System.Drawing.PointF($cx, ($cy + $r))
    $pts[5] = New-Object System.Drawing.PointF(($cx - $w), ($cy + $w))
    $pts[6] = New-Object System.Drawing.PointF(($cx - $r), $cy)
    $pts[7] = New-Object System.Drawing.PointF(($cx - $w), ($cy - $w))
    $b = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($color))
    $g.FillPolygon($b, $pts)
    $b.Dispose()
}

# 1) standard mode = 2x2 grid of rounded tiles, theme blue
$c = New-IconCanvas
Fill-RoundRect $c.G '#6D3AF0' 18 18 27 27 8
Fill-RoundRect $c.G '#6D3AF0' 51 18 27 27 8
Fill-RoundRect $c.G '#6D3AF0' 18 51 27 27 8
Fill-RoundRect $c.G '#C4B2F7' 51 51 27 27 8
Save-Icon $c (Join-Path $outDir 'icon-mode-standard.png')

# 2) AI mode = big four-pointed sparkle with a small companion star, violet
$c = New-IconCanvas
Fill-Sparkle $c.G '#8B5CF6' 46 50 34
Fill-Sparkle $c.G '#C4B2F7' 74 22 13
Save-Icon $c (Join-Path $outDir 'icon-mode-ai.png')
