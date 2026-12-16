# Renders catalog/catalog.html to catalog/Mahadev-Steel-Catalog.pdf with headless Microsoft Edge.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$edge = @(
  "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
  "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw "Microsoft Edge not found" }

$src = "file:///" + ((Join-Path $root "catalog/catalog.html") -replace "\\", "/")
$out = Join-Path $root "catalog/Mahadev-Steel-Catalog.pdf"
$profile = Join-Path $env:TEMP "ms-catalog-edge"

if (Test-Path $out) { Remove-Item $out }
$ErrorActionPreference = "Continue"
& $edge --headless=new --disable-gpu --no-pdf-header-footer --allow-file-access-from-files `
  --user-data-dir="$profile" --virtual-time-budget=90000 --run-all-compositor-stages-before-draw `
  --print-to-pdf="$out" $src 2>&1 | Out-Null
$ErrorActionPreference = "Stop"

$deadline = (Get-Date).AddSeconds(90)
while (-not (Test-Path $out) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }
if (-not (Test-Path $out)) { throw "PDF was not created" }
"{0} ({1:N1} MB)" -f $out, ((Get-Item $out).Length / 1MB)
