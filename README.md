# ImiFun

Popup kecil di tray untuk preview lagu YouTube dan Spotify, plus rak file sementara.
Windows, macOS, Linux. Dibuat dengan [Tauri](https://tauri.app) v2.

- **Sekarang:** popup turun sendiri dari tengah atas layar setiap ada lagu baru di Spotify atau YouTube (browser), menampilkan judul, artis, dan sampul, lalu hilang sendiri. Bisa dimatikan dari menu tray ("Notifikasi lagu").
- **Putar:** tempel link YouTube atau Spotify, langsung diputar. 5 terakhir tersimpan.
- **Rak:** taruh file di popup, seret keluar ke aplikasi lain. Hanya menyimpan path (file tidak disalin) dan kosong lagi saat ImiFun dijalankan ulang.
- **Hotkey:** `Ctrl+Shift+Space` membuka dan menutup popup. Klik ikon tray juga bisa.
- **Autostart:** aktif otomatis saat pertama dijalankan, bisa dimatikan dari menu tray.

## Pasang

```sh
# Windows (PowerShell)
irm https://imifun.imitech.id/install.ps1 | iex

# macOS / Linux
curl -fsSL https://imifun.imitech.id/install.sh | sh
```

Atau unduh dari [Releases](https://github.com/hilmynabilrifai93/imifun/releases/latest).

## Hemat RAM

Jendela (webview) hanya ada saat popup terbuka. Begitu kehilangan fokus atau ditutup,
jendela dihancurkan; saat idle yang hidup hanya proses tray kecil. Konsekuensinya popup
dibuat ulang tiap dibuka (sepersekian detik). Tab **Rak** disematkan supaya tidak menutup
saat Anda menyeret file dari aplikasi lain.

## Pengembangan

Perlu Node 20+, [Rust](https://rustup.rs), dan [prasyarat Tauri](https://tauri.app/start/prerequisites/).

```sh
npm install
npm run tauri dev      # jalankan app
npm run tauri build    # bangun installer
```

Hanya UI (tanpa Rust): `npm run dev`, buka http://localhost:1420. Rak file dan tray tidak aktif di mode ini.

## Rilis

```sh
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions (`.github/workflows/release.yml`) membangun installer Windows, macOS (Intel dan Apple Silicon),
dan Linux (`.deb`, `.rpm`, `.AppImage`) lalu melampirkannya ke GitHub Releases.

## Catatan teknis

- YouTube menolak embed dari origin `tauri://`, jadi video diputar lewat `site/player.html`
  yang dihosting di `https://imifun.imitech.id/player.html`. Halaman ini harus tetap online.
- Folder `site/` adalah landing page dan skrip install; di-deploy ke `imifun.imitech.id`.
- Notifikasi lagu membaca sesi media sistem: Windows (SMTC) dan Linux (MPRIS) mencakup Spotify dan browser; macOS hanya Music.app dan Spotify (tidak ada API publik untuk browser). Hanya menampilkan info, belum ada tombol kontrol.
- Belum ada code signing: Windows SmartScreen / macOS Gatekeeper bisa memperingatkan kalau file diunduh lewat browser.

## Lisensi

MIT
