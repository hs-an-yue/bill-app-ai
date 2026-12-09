# Generate the four tabbar icon pairs (home / bill / report / gear) in one
# consistent line style: 90x90 transparent PNG, 8-10px round stroke,
# gray-lavender idle / violet active (the app's violet theme).
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-tabbar-icons.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\tabbar'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$IDLE = '#B3AECB'
$ACTIVE = '#6D3AF0'

function New-Canvas {
    $bmp = New-Object System.Drawing.Bitmap(90, 90)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)
    return @{ Bmp = $bmp; G = $g }
}

function Save-Icon($c, [string]$out) {
    $c.G.Dispose()
    $c.Bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    $c.Bmp.Dispose()
    Write-Host "OK $out"
}

function New-Pen([string]$color, [float]$w) {
    $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml($color), $w)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    return $pen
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

function Draw-Home($g, [string]$color) {
    $pen = New-Pen $color 9
    $roof = New-Object 'System.Drawing.PointF[]' 3
    $roof[0] = New-Object System.Drawing.PointF(13, 43)
    $roof[1] = New-Object System.Drawing.PointF(45, 16)
    $roof[2] = New-Object System.Drawing.PointF(77, 43)
    $g.DrawLines($pen, $roof)
    $walls = New-Object 'System.Drawing.PointF[]' 4
    $walls[0] = New-Object System.Drawing.PointF(21, 38)
    $walls[1] = New-Object System.Drawing.PointF(21, 73)
    $walls[2] = New-Object System.Drawing.PointF(69, 73)
    $walls[3] = New-Object System.Drawing.PointF(69, 38)
    $g.DrawLines($pen, $walls)
    $door = New-Object 'System.Drawing.PointF[]' 4
    $door[0] = New-Object System.Drawing.PointF(38, 73)
    $door[1] = New-Object System.Drawing.PointF(38, 54)
    $door[2] = New-Object System.Drawing.PointF(52, 54)
    $door[3] = New-Object System.Drawing.PointF(52, 73)
    $g.DrawLines($pen, $door)
    $pen.Dispose()
}

function Draw-Bill($g, [string]$color) {
    $pen = New-Pen $color 9
    $p = New-RoundRectPath 23 13 44 64 10
    $g.DrawPath($pen, $p)
    $p.Dispose()
    $g.DrawLine($pen, [float]34, [float]34, [float]56, [float]34)
    $g.DrawLine($pen, [float]34, [float]46, [float]56, [float]46)
    $g.DrawLine($pen, [float]34, [float]58, [float]47, [float]58)
    $pen.Dispose()
}

function Draw-Report($g, [string]$color) {
    $pen = New-Pen $color 10
    $g.DrawLine($pen, [float]30, [float]50, [float]30, [float]64)
    $g.DrawLine($pen, [float]45, [float]38, [float]45, [float]64)
    $g.DrawLine($pen, [float]60, [float]26, [float]60, [float]64)
    $pen.Dispose()
    $pen = New-Pen $color 8
    $g.DrawLine($pen, [float]23, [float]73, [float]67, [float]73)
    $pen.Dispose()
}

function Draw-Gear($g, [string]$color) {
    $cx = 45.0
    $cy = 45.0
    $pen = New-Pen $color 9
    for ($i = 0; $i -lt 8; $i++) {
        $a = $i * [Math]::PI / 4.0
        $x1 = $cx + [Math]::Cos($a) * 24.0
        $y1 = $cy + [Math]::Sin($a) * 24.0
        $x2 = $cx + [Math]::Cos($a) * 31.0
        $y2 = $cy + [Math]::Sin($a) * 31.0
        $g.DrawLine($pen, [float]$x1, [float]$y1, [float]$x2, [float]$y2)
    }
    $pen.Dispose()
    $pen = New-Pen $color 8
    $g.DrawEllipse($pen, [float]24, [float]24, [float]42, [float]42)
    $pen.Dispose()
    $pen = New-Pen $color 7
    $g.DrawEllipse($pen, [float]37, [float]37, [float]16, [float]16)
    $pen.Dispose()
}

$icons = @(
    @{ name = 'home'; draw = ${function:Draw-Home} },
    @{ name = 'bill'; draw = ${function:Draw-Bill} },
    @{ name = 'report'; draw = ${function:Draw-Report} },
    @{ name = 'gear'; draw = ${function:Draw-Gear} }
)

foreach ($ic in $icons) {
    foreach ($v in @(@{ suffix = ''; color = $IDLE }, @{ suffix = '-active'; color = $ACTIVE })) {
        $c = New-Canvas
        & $ic.draw $c.G $v.color
        Save-Icon $c (Join-Path $outDir ($ic.name + $v.suffix + '.png'))
    }
}
