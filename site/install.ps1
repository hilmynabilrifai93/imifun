# Installer ImiFun untuk Windows.
#   irm https://imifun.imitech.id/install.ps1 | iex
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = 'hilmynabilrifai93/imifun'

# Cari versi terbaru lewat redirect github.com/.../releases/latest (bukan API, jadi tidak kena batas permintaan).
try {
    $page = Invoke-WebRequest "https://github.com/$repo/releases/latest" -UseBasicParsing -Headers @{ 'User-Agent' = 'imifun-installer' }
    $final = if ($page.BaseResponse.ResponseUri) { $page.BaseResponse.ResponseUri.AbsoluteUri } else { $page.BaseResponse.RequestMessage.RequestUri.AbsoluteUri }
} catch {
    throw 'Tidak bisa menghubungi GitHub. Cek koneksi internet.'
}
$tag = ($final -split '/')[-1]
if ($tag -notmatch '^v\d') { throw 'Belum ada rilis di GitHub.' }
$ver = $tag.TrimStart('v')

$name = "ImiFun_${ver}_x64-setup.exe"
$url = "https://github.com/$repo/releases/download/$tag/$name"
$file = Join-Path $env:TEMP $name

Write-Host "Mengunduh imifun $tag..."
try {
    Invoke-WebRequest $url -OutFile $file -UseBasicParsing
} catch {
    throw "Gagal mengunduh $name"
}

# Tutup yang sedang berjalan supaya bisa ditimpa.
Get-Process imifun -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 500

Write-Host 'Memasang...'
Start-Process $file -ArgumentList '/S' -Wait
Remove-Item $file -Force

$exe = Join-Path $env:LOCALAPPDATA 'ImiFun\imifun.exe'
if (Test-Path $exe) { Start-Process $exe }
Write-Host "Selesai. imifun $tag terpasang. Tekan Ctrl+Shift+Space untuk membuka popup."
