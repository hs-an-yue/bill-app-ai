# Generate the full-screen page background gradient as an indexed PNG.
# Vapor mode has no CSS gradient support, so the background is a pre-rendered
# image stretched to fill the page.
# The gradient is nearly flat (a few levels over 1600px), which bands visibly on
# 8-bit displays, so it is dithered with an 8x8 ordered (Bayer) pattern: the
# pattern breaks the bands up while staying periodic, so PNG still compresses it
# well (random noise would push this past 1 MB). Indexed 8bpp keeps it small.
# Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-bg.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$out = Join-Path $PSScriptRoot '..\static\bg\page-bg.png'
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

$W = 720
$H = 1600

# Vertical gradient stops (candidate A, two-segment):
#   0%    #FBFAFE  near-white with a violet hint
#   55%   #F7F4FD  light lavender
#   100%  #F6F3FB  the app's base background, so the page bottom matches the theme
$stops = @(
    @{ t = 0.0; c = @(0xFB, 0xFA, 0xFE) },
    @{ t = 0.55; c = @(0xF7, 0xF4, 0xFD) },
    @{ t = 1.0; c = @(0xF6, 0xF3, 0xFB) }
)

# Bayer 8x8 matrix (0..63); thresholds split it into -1 / 0 / +1 dither levels.
# Using one value for all three channels keeps the palette to 3 entries per base color.
$bayer = @(
    @(0, 32, 8, 40, 2, 34, 10, 42),
    @(48, 16, 56, 24, 50, 18, 58, 26),
    @(12, 44, 4, 36, 14, 46, 6, 38),
    @(60, 28, 52, 20, 62, 30, 54, 22),
    @(3, 35, 11, 43, 1, 33, 9, 41),
    @(51, 19, 59, 27, 49, 17, 57, 25),
    @(15, 47, 7, 39, 13, 45, 5, 37),
    @(63, 31, 55, 23, 61, 29, 53, 21)
)

$rowColor = New-Object 'int[][]' $H
for ($y = 0; $y -lt $H; $y++) {
    $p = $y / ($H - 1)
    $a = $stops[0]; $b = $stops[$stops.Count - 1]
    for ($i = 0; $i -lt $stops.Count - 1; $i++) {
        if ($p -ge $stops[$i].t -and $p -le $stops[$i + 1].t) {
            $a = $stops[$i]; $b = $stops[$i + 1]; break
        }
    }
    $span = $b.t - $a.t
    $k = if ($span -gt 0) { ($p - $a.t) / $span } else { 0 }
    $rowColor[$y] = @(
        [int][Math]::Round($a.c[0] + ($b.c[0] - $a.c[0]) * $k),
        [int][Math]::Round($a.c[1] + ($b.c[1] - $a.c[1]) * $k),
        [int][Math]::Round($a.c[2] + ($b.c[2] - $a.c[2]) * $k)
    )
}

# Pass 2: build the palette from the base colors plus their +/-1 dither variants
$index = @{}
$palette = New-Object System.Collections.Generic.List[int[]]
function Add-Color([int]$r, [int]$g, [int]$b) {
    $r = [Math]::Max(0, [Math]::Min(255, $r))
    $g = [Math]::Max(0, [Math]::Min(255, $g))
    $b = [Math]::Max(0, [Math]::Min(255, $b))
    $key = "$r,$g,$b"
    if (-not $script:index.ContainsKey($key)) {
        $script:index[$key] = $script:palette.Count
        $script:palette.Add(@($r, $g, $b))
    }
}
for ($y = 0; $y -lt $H; $y++) {
    $c = $rowColor[$y]
    for ($dr = -1; $dr -le 1; $dr++) {
        for ($dg = -1; $dg -le 1; $dg++) {
            for ($db = -1; $db -le 1; $db++) {
                Add-Color ($c[0] + $dr) ($c[1] + $dg) ($c[2] + $db)
            }
        }
    }
}
if ($palette.Count -gt 256) { throw "palette has $($palette.Count) entries, over the 256 limit" }
Write-Host "palette entries: $($palette.Count)"

# Pass 3: write pixels as palette indices with dither
$bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format8bppIndexed)
$pal = $bmp.Palette
for ($i = 0; $i -lt $palette.Count; $i++) {
    $c = $palette[$i]
    $pal.Entries[$i] = [System.Drawing.Color]::FromArgb(255, $c[0], $c[1], $c[2])
}
$bmp.Palette = $pal

$rect = New-Object System.Drawing.Rectangle(0, 0, $W, $H)
$data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::WriteOnly, [System.Drawing.Imaging.PixelFormat]::Format8bppIndexed)
$buf = New-Object byte[] ($data.Stride * $H)

for ($y = 0; $y -lt $H; $y++) {
    $c = $rowColor[$y]
    $row = $y * $data.Stride
    $by = $bayer[$y -band 7]
    for ($x = 0; $x -lt $W; $x++) {
        $v = $by[$x -band 7]
        $off = if ($v -lt 16) { -1 } elseif ($v -lt 48) { 0 } else { 1 }
        $r = [Math]::Max(0, [Math]::Min(255, ($c[0] + $off)))
        $g = [Math]::Max(0, [Math]::Min(255, ($c[1] + $off)))
        $b = [Math]::Max(0, [Math]::Min(255, ($c[2] + $off)))
        $buf[$row + $x] = [byte]$index["$r,$g,$b"]
    }
}

[System.Runtime.InteropServices.Marshal]::Copy($buf, 0, $data.Scan0, $buf.Length)
$bmp.UnlockBits($data)
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

$size = [Math]::Round((Get-Item $out).Length / 1KB, 1)
Write-Host "OK $out (${size} KB)"
