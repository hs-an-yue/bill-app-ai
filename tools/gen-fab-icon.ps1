# Generate the FAB (bottom-right action button) glyph: a white "AI" wordmark
# with a sparkle accent, so the button reads as AI at a glance.
# 96x96 transparent PNG (displayed at ~30px inside the violet circle).
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-fab-icon.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$outDir = Join-Path $PSScriptRoot '..\static\tabbar'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$bmp = New-Object System.Drawing.Bitmap(96, 96)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

# --- "AI" wordmark: bold condensed sans, scaled to a fixed ink height ---
$family = $null
$installed = (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }
foreach ($name in @('Arial Black', 'Arial', 'Segoe UI', 'Helvetica')) {
    if ($installed -contains $name) { $family = New-Object System.Drawing.FontFamily($name); break }
}
if ($family -eq $null) { throw 'No suitable sans font installed' }

$fmt = New-Object System.Drawing.StringFormat
$fmt.Alignment = [System.Drawing.StringAlignment]::Near
$fmt.LineAlignment = [System.Drawing.StringAlignment]::Near
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddString('AI', $family, 1, 100, (New-Object System.Drawing.PointF(0, 0)), $fmt)
$box = $path.GetBounds()

# Target ink height 48px, ink area centered at (43, 54)
$target = 48.0
$scale = $target / $box.Height
$m = New-Object System.Drawing.Drawing2D.Matrix
$m.Scale([float]$scale, [float]$scale)
$m.Translate([float](43 - ($box.X + $box.Width / 2) * $scale), [float](54 - ($box.Y + $box.Height / 2) * $scale))
$path.Transform($m)
$m.Dispose()
$white = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$g.FillPath($white, $path)
$path.Dispose()
$white.Dispose()
$family.Dispose()

# --- Sparkle accent at the top-right of the "I" ---
function Fill-Sparkle($g, [string]$color, [float]$cx, [float]$cy, [float]$r) {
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
Fill-Sparkle $g '#FFFFFF' 79 20 13

$g.Dispose()
$out = Join-Path $outDir 'fab-ai.png'
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Host "OK $out"
