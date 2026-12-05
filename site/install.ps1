# Installer ImiFun untuk Windows.
#   irm https://imifun.imitech.id/install.ps1 | iex
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = 'hilmynabilrifai93/imifun'

try {
    $rel = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'imifun-installer' }
} catch {
    throw 'Tidak bisa membaca rilis terbaru (apakah sudah ada rilis?)'
}

$asset = $rel.assets | Where-Object { $_.name -like '*_x64-setup.exe' } | Select-Object -First 1
if (-not $asset) { throw 'File installer Windows tidak ada di rilis' }

$file = Join-Path $env:TEMP $asset.name
Write-Host 'Mengunduh ImiFun...'
Invoke-WebRequest $asset.browser_download_url -OutFile $file -UseBasicParsing

Write-Host 'Memasang...'
Start-Process $file -ArgumentList '/S' -Wait
Remove-Item $file -Force

$exe = Join-Path $env:LOCALAPPDATA 'ImiFun\imifun.exe'
if (Test-Path $exe) { Start-Process $exe }
Write-Host 'Selesai. Tekan Ctrl+Shift+Space untuk membuka popup.'
