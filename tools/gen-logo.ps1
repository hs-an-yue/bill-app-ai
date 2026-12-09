# Generate the app logo shown on the welcome page: a flat rounded-square icon on a
# transparent background, drawn at 4x (384px) in a 96-unit coordinate system.
# Four designs are kept below; $Design picks the one exported as logo.png.
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-logo.ps1
#   powershell -ExecutionPolicy Bypass -File tools\gen-logo.ps1 -All -OutDir <dir>
#     -> exports every design as logo-1.png ... logo-4.png
param(
    [string]$OutDir = '',
    [switch]$All
)
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

if ($OutDir -eq '') { $OutDir = Join-Path $PSScriptRoot '..\static\welcome' }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# monogram | coin-check | ledger | hanzi
$Design = 'hanzi'

$BLUE = '#6D3AF0'
$GREEN = '#2BC48A'
$AMBER = '#F5A623'
$WHITE = '#FFFFFF'
$VIOLET_L = '#8B5CF6'
$VIOLET_D = '#6D28D9'
$S = 4   # 96 units -> 384px

# Diagonal violet gradient brush over the full icon canvas
function New-VioletBrush {
    $rect = New-Object System.Drawing.RectangleF(0, 0, (96 * $S), (96 * $S))
    $c1 = [System.Drawing.ColorTranslator]::FromHtml($VIOLET_L)
    $c2 = [System.Drawing.ColorTranslator]::FromHtml($VIOLET_D)
    return New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal)
}

function New-Canvas {
    $bmp = New-Object System.Drawing.Bitmap((96 * $S), (96 * $S))
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.ScaleTransform([float]$S, [float]$S)
    return @{ Bmp = $bmp; G = $g }
}

function Save-Png($c, [string]$out) {
    $c.G.Dispose()
    $c.Bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    $c.Bmp.Dispose()
    Write-Host "OK $out"
}

function To-Color($color) {
    if ($color -is [string]) { return [System.Drawing.ColorTranslator]::FromHtml($color) }
    return $color
}

function New-Brush($color) {
    $col = To-Color $color
    return New-Object System.Drawing.SolidBrush($col)
}

function New-Pen($color, [float]$width) {
    $col = To-Color $color
    $pen = New-Object System.Drawing.Pen($col, $width)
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

# App-icon shape: rounded square inset 1 unit so the anti-aliased edge is not clipped
function Draw-Base($g) {
    $p = New-RoundRectPath 1 1 94 94 25
    $b = New-Brush $BLUE
    $g.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
}

function Draw-Dot($g, $color, [float]$cx, [float]$cy, [float]$r) {
    $b = New-Brush $color
    $g.FillEllipse($b, ($cx - $r), ($cy - $r), (2 * $r), (2 * $r))
    $b.Dispose()
}

function Draw-Ring($g, $color, [float]$cx, [float]$cy, [float]$r, [float]$w) {
    $pen = New-Pen $color $w
    $g.DrawEllipse($pen, ($cx - $r), ($cy - $r), (2 * $r), (2 * $r))
    $pen.Dispose()
}

# pts: array of [x, y] pairs, joined with round caps and round corners
function Draw-Polyline($g, $color, [float]$w, [object[]]$pts) {
    $pen = New-Pen $color $w
    $arr = New-Object 'System.Drawing.PointF[]' $pts.Count
    for ($i = 0; $i -lt $pts.Count; $i++) {
        $arr[$i] = New-Object System.Drawing.PointF([float]$pts[$i][0], [float]$pts[$i][1])
    }
    $g.DrawLines($pen, $arr)
    $pen.Dispose()
}

# Geometric yen sign from round-capped strokes: two arms meeting at the junction
# (cx, jy), a stem below it and two bars.
function Draw-Yen($g, $color, [float]$w, [float]$cx, [float]$jy, [float]$arm, [float]$stem, [float]$barHalf, [float]$bar1, [float]$bar2) {
    Draw-Polyline $g $color $w @(@(($cx - $arm), ($jy - $arm)), @($cx, $jy), @(($cx + $arm), ($jy - $arm)))
    $pen = New-Pen $color $w
    $g.DrawLine($pen, $cx, $jy, $cx, ($jy + $stem))
    $g.DrawLine($pen, ($cx - $barHalf), $bar1, ($cx + $barHalf), $bar1)
    $g.DrawLine($pen, ($cx - $barHalf), $bar2, ($cx + $barHalf), $bar2)
    $pen.Dispose()
}

# 1) monogram: bold white yen sign, the symbol every amount in the app carries
function New-LogoMonogram {
    $c = New-Canvas
    Draw-Base $c.G
    Draw-Yen $c.G $WHITE 8 48 42 18.5 31 14.5 50.5 63
    return $c
}

# 2) coin-check: white coin with a blue yen sign plus a green "recorded" check
#    badge. Reads as "money, noted down" even at small sizes. The badge center
#    sits 7 units from the rounded corner's center, so its halo stays inside.
function New-LogoCoinCheck {
    $c = New-Canvas
    Draw-Base $c.G
    Draw-Dot $c.G $WHITE 40.5 40.5 25.5
    Draw-Ring $c.G ([System.Drawing.Color]::FromArgb(36, 52, 120, 246)) 40.5 40.5 19.8 1.6
    Draw-Yen $c.G $BLUE 5.2 40.5 38.2 10.4 16.5 8 44.8 51.4
    Draw-Dot $c.G $WHITE 65 65 16
    Draw-Dot $c.G $GREEN 65 65 12.4
    Draw-Polyline $c.G $WHITE 3.6 @(@(59.4, 65.2), @(63.3, 69.1), @(70.8, 60.9))
    return $c
}

# 3) ledger: white account book with an amber margin rule and a yen sign on the cover
function New-LogoLedger {
    $c = New-Canvas
    Draw-Base $c.G
    $p = New-RoundRectPath 23 17 50 62 9
    $b = New-Brush $WHITE
    $c.G.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
    $pen = New-Pen $AMBER 2.5
    $c.G.DrawLine($pen, [float]31.5, [float]27, [float]31.5, [float]69)
    $pen.Dispose()
    Draw-Yen $c.G $BLUE 5.5 53.5 40.5 11 17.5 8.5 47.5 54.5
    return $c
}

# U+8D26 is the "zhang" character of "ji zhang" (bookkeeping). Kept as a code
# point so this file stays ASCII: Windows PowerShell 5.1 reads BOM-less UTF-8 as ANSI.
$TEXT = [string][char]0x8D26

# First installed CJK sans font from the preference list wins
function New-CjkFontFamily {
    $names = (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }
    foreach ($name in @('Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', 'Source Han Sans SC', 'SimHei', 'DengXian')) {
        if ($names -contains $name) { return (New-Object System.Drawing.FontFamily($name)) }
    }
    throw 'No CJK font is installed'
}

# Bold outline of one character: its ink box is scaled to targetHeight (px) and
# centered on the canvas. Measuring the ink box matters because CJK glyphs do
# not fill their em box, so centering the em box leaves the glyph off-center.
function New-GlyphPath([string]$text, $family, [float]$targetHeight) {
    $origin = New-Object System.Drawing.PointF(0, 0)
    $format = New-Object System.Drawing.StringFormat
    $probe = New-Object System.Drawing.Drawing2D.GraphicsPath
    $probe.AddString($text, $family, 1, [float]1000, $origin, $format)
    $box = $probe.GetBounds()
    $probe.Dispose()
    $em = 1000 * $targetHeight / $box.Height
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $p.AddString($text, $family, 1, $em, $origin, $format)
    $box = $p.GetBounds()
    $m = New-Object System.Drawing.Drawing2D.Matrix
    $m.Translate((48 * $S - $box.X - $box.Width / 2), (48 * $S - $box.Y - $box.Height / 2))
    $p.Transform($m)
    $m.Dispose()
    $format.Dispose()
    return $p
}

# 4a) hanzi on white tile with violet gradient glyph: used on the violet
#     welcome screen, where a violet tile would blend into the background.
function New-LogoHanziWhite {
    $bmp = New-Object System.Drawing.Bitmap((96 * $S), (96 * $S))
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $p = New-RoundRectPath 4 4 (94 * $S) (94 * $S) (25 * $S)
    $b = New-Brush $WHITE
    $g.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
    $family = New-CjkFontFamily
    $p = New-GlyphPath $TEXT $family (56 * $S)
    $b = New-VioletBrush
    $g.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
    $family.Dispose()
    return @{ Bmp = $bmp; G = $g }
}

# 4b) hanzi white on a violet gradient tile: used on light pages (About),
#     where a white tile would wash into the near-white background.
function New-LogoHanziPurple {
    $bmp = New-Object System.Drawing.Bitmap((96 * $S), (96 * $S))
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $p = New-RoundRectPath 4 4 (94 * $S) (94 * $S) (25 * $S)
    $b = New-VioletBrush
    $g.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
    $family = New-CjkFontFamily
    $p = New-GlyphPath $TEXT $family (56 * $S)
    $b = New-Brush $WHITE
    $g.FillPath($b, $p)
    $b.Dispose()
    $p.Dispose()
    $family.Dispose()
    return @{ Bmp = $bmp; G = $g }
}

function Export-All([string]$dir) {
    $i = 0
    foreach ($make in @(${function:New-LogoMonogram}, ${function:New-LogoCoinCheck}, ${function:New-LogoLedger}, ${function:New-LogoHanziPurple})) {
        $i++
        $c = & $make
        Save-Png $c (Join-Path $dir ("logo-" + $i + ".png"))
    }
}

if ($All) {
    Export-All $OutDir
} else {
    switch ($Design) {
        'monogram' { $c = New-LogoMonogram }
        'coin-check' { $c = New-LogoCoinCheck }
        'ledger' { $c = New-LogoLedger }
        'hanzi' {
            # Welcome screen (violet bg): white tile + violet glyph
            Save-Png (New-LogoHanziWhite) (Join-Path $OutDir 'logo.png')
            # About page (light bg): violet tile + white glyph
            $aboutDir = Join-Path $PSScriptRoot '..\static\about'
            New-Item -ItemType Directory -Force -Path $aboutDir | Out-Null
            Save-Png (New-LogoHanziPurple) (Join-Path $aboutDir 'logo.png')
            exit 0
        }
    }
    Save-Png $c (Join-Path $OutDir 'logo.png')
}
