# Generate the category icons (record page grid / bill page rows / home rows) as
# SOLID rounded PNGs on transparent bg - 14 glyphs cover 15 categories: income
# "other" (qita-in) reuses the dots glyph of expense "other".
# Source: Phosphor Icons (MIT, https://github.com/phosphor-icons/core), "fill" weight,
# pinned to 2.1.1. Slightly softer than the previous 2px outline set and closer to
# the app's soft-card theme. Emoji are not allowed as UI icons.
# Each SVG is wrapped in a tiny HTML page and rasterized by headless Chrome/Edge at
# 96x96 (3x of the ~32px display size) with a transparent background. Run:
#   powershell -ExecutionPolicy Bypass -File tools\gen-cat-icons.ps1
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$outDir = Join-Path $PSScriptRoot '..\static\cats'
$tmpDir = Join-Path $env:TEMP ('cat-icons-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

# Headless renderer: prefer Chrome, fall back to Edge (same engine/flags)
$browser = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome/Edge not found' }

# Vivid tones matched to each tint family (see common/cats.js): orange/green/blue,
# violet, red for the red envelope, gray for "other"
$colors = @{
    orange = '#FF9F43'; green = '#2BC48A'; blue = '#5B8DEF'
    violet = '#8B5CF6'; red = '#F5534D'; gray = '#A0A3B1'
}

# category key -> phosphor fill icon name
$icons = [ordered]@{
    'canyin'   = @('fork-knife',      $colors.orange)
    'jiaotong' = @('bus',             $colors.green)
    'gouwu'    = @('shopping-bag',    $colors.blue)
    'shengxian' = @('carrot',         $colors.orange)
    'yule'     = @('game-controller', $colors.violet)
    'jiudian'  = @('bed',             $colors.blue)
    'fangzu'   = @('house-line',      $colors.violet)
    'yiliao'   = @('pill',            $colors.green)
    'xuexi'    = @('book',            $colors.blue)
    'renqing'  = @('gift',            $colors.violet)
    'gongzi'   = @('briefcase',       $colors.blue)
    'jianzhi'  = @('laptop',          $colors.orange)
    'licai'    = @('chart-line-up',   $colors.green)
    'baoxiao'  = @('receipt',         $colors.violet)
    'hongbao'  = @('envelope',        $colors.red)
    'chuzu'    = @('house',           $colors.orange)
    'jiekuan'  = @('hand-coins',      $colors.red)
    'dianzi'   = @('wallet',          $colors.blue)
    'huankuan' = @('arrow-counter-clockwise', $colors.green)
    'qita'     = @('dots-three',      $colors.gray)
}

$client = New-Object System.Net.WebClient
$profileDir = Join-Path $tmpDir 'profile'

foreach ($k in $icons.Keys) {
    $name, $color = $icons[$k]
    $svg = $client.DownloadString("https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/fill/$name-fill.svg")
    $html = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block;width:96px;height:96px;color:' + $color + '}</style>' + $svg
    $htmlPath = Join-Path $tmpDir ($k + '.html')
    [System.IO.File]::WriteAllText($htmlPath, $html)
    $pngPath = Join-Path $outDir ($k + '.png')
    # Start-Process instead of call operator: headless Chrome writes harmless notices to
    # stderr, which would abort the script under $ErrorActionPreference='Stop'
    $chromeArgs = @(
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        "--user-data-dir=$profileDir", '--window-size=96,96', '--default-background-color=00000000',
        "--screenshot=$pngPath",
        ('file:///' + $htmlPath.Replace('\', '/'))
    )
    Start-Process -FilePath $browser -ArgumentList $chromeArgs -Wait -WindowStyle Hidden | Out-Null
    if (-not (Test-Path $pngPath)) { throw "render failed: $k" }
    Write-Host "OK $pngPath"
}

Remove-Item -Recurse -Force $tmpDir
