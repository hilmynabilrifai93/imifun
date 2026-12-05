#!/bin/sh
# Installer ImiFun untuk macOS dan Linux.
#   curl -fsSL https://imifun.imitech.id/install.sh | sh
set -eu

REPO="hilmynabilrifai93/imifun"
API="https://api.github.com/repos/$REPO/releases/latest"

die() { printf 'Gagal: %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

have curl || die "curl tidak ditemukan"

json=$(curl -fsSL "$API") || die "tidak bisa membaca rilis terbaru (apakah sudah ada rilis?)"
urls=$(printf '%s' "$json" | grep -o '"browser_download_url": *"[^"]*"' | sed 's/.*"\(https[^"]*\)"/\1/')
pick() { printf '%s\n' "$urls" | grep -E "$1" | head -n 1 || true; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

os=$(uname -s)
arch=$(uname -m)

case "$os" in
  Darwin)
    case "$arch" in
      arm64) pat='aarch64\.dmg$' ;;
      x86_64) pat='x64\.dmg$' ;;
      *) die "arsitektur $arch belum didukung" ;;
    esac
    url=$(pick "$pat")
    [ -n "$url" ] || die "file .dmg untuk $arch tidak ada di rilis"
    echo "Mengunduh ImiFun..."
    curl -fL --progress-bar "$url" -o "$tmp/imifun.dmg"
    mkdir "$tmp/mnt"
    hdiutil attach -nobrowse -readonly -quiet -mountpoint "$tmp/mnt" "$tmp/imifun.dmg"
    rm -rf /Applications/ImiFun.app
    cp -R "$tmp/mnt/ImiFun.app" /Applications/
    hdiutil detach -quiet "$tmp/mnt"
    echo "Terpasang di /Applications/ImiFun.app"
    open -a ImiFun
    ;;
  Linux)
    case "$arch" in
      x86_64|amd64) ;;
      *) die "arsitektur $arch belum didukung" ;;
    esac
    if have dpkg && have apt-get; then
      url=$(pick '_amd64\.deb$')
      [ -n "$url" ] || die "file .deb tidak ada di rilis"
      echo "Mengunduh ImiFun (.deb)..."
      curl -fL --progress-bar "$url" -o "$tmp/imifun.deb"
      sudo apt-get install -y "$tmp/imifun.deb"
    elif have rpm && { have dnf || have zypper; }; then
      url=$(pick '\.x86_64\.rpm$')
      [ -n "$url" ] || die "file .rpm tidak ada di rilis"
      echo "Mengunduh ImiFun (.rpm)..."
      curl -fL --progress-bar "$url" -o "$tmp/imifun.rpm"
      if have dnf; then sudo dnf install -y "$tmp/imifun.rpm"; else sudo zypper --non-interactive install --allow-unsigned-rpm "$tmp/imifun.rpm"; fi
    else
      url=$(pick '\.AppImage$')
      [ -n "$url" ] || die "file .AppImage tidak ada di rilis"
      echo "Mengunduh ImiFun (AppImage)..."
      mkdir -p "$HOME/.local/bin"
      curl -fL --progress-bar "$url" -o "$HOME/.local/bin/imifun"
      chmod +x "$HOME/.local/bin/imifun"
      echo "Terpasang di ~/.local/bin/imifun (pastikan folder itu ada di PATH)"
    fi
    echo "Jalankan: imifun"
    ;;
  *)
    die "sistem $os tidak didukung. Untuk Windows pakai install.ps1"
    ;;
esac

echo "Selesai. Tekan Ctrl+Shift+Space untuk membuka popup."
