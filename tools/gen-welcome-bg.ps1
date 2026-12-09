# Generate the welcome (splash) page background: full-screen violet gradient
# with soft diagonal light rays and a pink glow, matching the reference theme.
# Canvas 720x1600, stretched to fill the page.
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-welcome-bg.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$out = Join-Path $PSScriptRoot '..\static\welcome\bg.png'
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

$W = 720
$H = 1600

$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

# Vertical gradient: vivid violet -> deep violet
$rect = New-Object System.Drawing.RectangleF(0, 0, $W, $H)
$c1 = [System.Drawing.ColorTranslator]::FromHtml('#8B5CF6')
$c2 = [System.Drawing.ColorTranslator]::FromHtml('#5B21B6')
$brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, [System.Drawing.Drawing2D.LinearGradientMode]::Vertical)
$g.FillRectangle($brush, $rect)
$brush.Dispose()

# Diagonal light rays: translucent white bands sweeping from upper right to lower left
$rays = @(
    @{ X = 90;  W = 120; A = 10 },
    @{ X = 260; W = 70;  A = 8 },
    @{ X = 380; W = 150; A = 7 },
    @{ X = 580; W = 90;  A = 9 }
)
foreach ($ray in $rays) {
    $pts = New-Object 'System.Drawing.PointF[]' 4
    $pts[0] = New-Object System.Drawing.PointF([float]($ray.X), [float]0)
    $pts[1] = New-Object System.Drawing.PointF([float]($ray.X + $ray.W), [float]0)
    $pts[2] = New-Object System.Drawing.PointF([float]($ray.X + $ray.W - 260), [float]$H)
    $pts[3] = New-Object System.Drawing.PointF([float]($ray.X - 260), [float]$H)
    $b = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb($ray.A, 255, 255, 255))
    $g.FillPolygon($b, $pts)
    $b.Dispose()
}

# Soft pink glow near the bottom for warmth
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow.AddEllipse([float](-140), [float](900), [float]1000, [float]900)
$pgb = New-Object System.Drawing.Drawing2D.PathGradientBrush($glow)
$pgb.CenterColor = [System.Drawing.Color]::FromArgb(40, 244, 114, 182)
$pgb.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 244, 114, 182))
$g.FillPath($pgb, $glow)
$pgb.Dispose()
$glow.Dispose()

$g.Dispose()
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Host "OK $out"
