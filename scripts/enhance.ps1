# Crops the brochure, AI-upscales every photo 4x with Real-ESRGAN and exports web images.
# Put new job photos in source-photos/new/<category>/ and run this script again.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

python scripts/crop_tiles.py crop
python scripts/images.py prep

$esrgan = Join-Path $root "tools/esrgan/realesrgan-ncnn-vulkan.exe"
New-Item -ItemType Directory -Force tools/esr-out | Out-Null
& $esrgan -i tools/esr-in -o tools/esr-out -n realesrgan-x4plus -s 4 -f png
if ($LASTEXITCODE -ne 0) { throw "Real-ESRGAN failed" }

python scripts/images.py post
