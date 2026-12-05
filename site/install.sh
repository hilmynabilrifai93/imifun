#!/bin/sh
# Installer ImiFun untuk macOS dan Linux.
#   curl -fsSL https://imifun.imitech.id/install.sh | sh
set -eu

REPO="hilmynabilrifai93/imifun"

die() { printf 'Gagal: %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

have curl || die "curl tidak ditemukan"

# Versi terbaru lewat redirect github.com/.../releases/latest (bukan API, jadi tidak kena batas permintaan).
final=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest") || die "tidak bisa menghubungi GitHub"
tag=${final##*/}
case "$tag" in v[0-9]*) ;; *) die "belum ada rilis di GitHub" ;; esac
ver=${tag#v}
base="https://github.com/$REPO/releases/download/$tag"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

os=$(uname -s)
arch=$(uname -m)

case "$os" in
  Darwin)
    case "$arch" in
      arm64) dmg="ImiFun_${ver}_aarch64.dmg" ;;
      x86_64) dmg="ImiFun_${ver}_x64.dmg" ;;
      *) die "arsitektur $arch belum didukung" ;;
    esac
    echo "Mengunduh imifun $tag..."
    curl -fL --progress-bar "$base/$dmg" -o "$tmp/imifun.dmg" || die "gagal mengunduh $dmg"
    pkill -x imifun 2>/dev/null || true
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
      echo "Mengunduh imifun $tag (.deb)..."
      curl -fL --progress-bar "$base/ImiFun_${ver}_amd64.deb" -o "$tmp/imifun.deb" || die "gagal mengunduh .deb"
      sudo apt-get install -y "$tmp/imifun.deb"
    elif have rpm && { have dnf || have zypper; }; then
      echo "Mengunduh imifun $tag (.rpm)..."
      curl -fL --progress-bar "$base/ImiFun-${ver}-1.x86_64.rpm" -o "$tmp/imifun.rpm" || die "gagal mengunduh .rpm"
      if have dnf; then sudo dnf install -y "$tmp/imifun.rpm"; else sudo zypper --non-interactive install --allow-unsigned-rpm "$tmp/imifun.rpm"; fi
    else
      echo "Mengunduh imifun $tag (AppImage)..."
      mkdir -p "$HOME/.local/bin"
      curl -fL --progress-bar "$base/ImiFun_${ver}_amd64.AppImage" -o "$HOME/.local/bin/imifun" || die "gagal mengunduh AppImage"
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
