//! ImiFun: popup ringan di tray.
//!
//! Hemat RAM: jendela (webview) hanya ada saat popup terbuka. Begitu hilang fokus atau
//! ditutup, webview dihancurkan, jadi saat idle yang hidup hanya proses tray kecil ini.

mod nowplaying;

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, RunEvent, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const WINDOW: &str = "main";

/// Kapan popup terakhir ditutup (ms). Klik tray membuat popup kehilangan fokus (tertutup)
/// lebih dulu lalu toggle; tanpa ini popup langsung terbuka lagi.
static LAST_CLOSE: AtomicU64 = AtomicU64::new(0);

/// Disematkan (tab Rak): popup tidak ditutup saat fokus pindah, supaya file bisa
/// di-drag dari aplikasi lain.
static PINNED: AtomicBool = AtomicBool::new(false);

/// Penanda satu kali jalan ImiFun. Rak file disimpan per sesi ini, bukan selamanya.
static SESSION: AtomicU64 = AtomicU64::new(0);

/// Popup dibuka otomatis oleh lagu baru (bukan oleh pengguna). Dibaca sekali oleh UI.
static AUTO: AtomicBool = AtomicBool::new(false);

/// Notifikasi lagu aktif. Bisa dimatikan dari menu tray (disimpan sebagai file penanda).
static NOTIFY: AtomicBool = AtomicBool::new(true);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[tauri::command]
fn set_pinned(pinned: bool) {
    PINNED.store(pinned, Ordering::Relaxed);
}

#[tauri::command]
fn session_id() -> u64 {
    SESSION.load(Ordering::Relaxed)
}

#[tauri::command]
fn take_auto() -> bool {
    AUTO.swap(false, Ordering::Relaxed)
}

#[tauri::command]
fn now_playing() -> Option<nowplaying::NowPlaying> {
    nowplaying::current()
}

fn hotkey() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space)
}

/// Taruh popup di tengah atas layar utama, seperti notifikasi.
fn place_top(w: &WebviewWindow) {
    let Ok(Some(monitor)) = w.primary_monitor() else {
        return;
    };
    let Ok(size) = w.outer_size() else {
        return;
    };
    let scale = monitor.scale_factor();
    // macOS: lewati menu bar; lainnya cukup sedikit jarak dari tepi atas.
    let top = if cfg!(target_os = "macos") { 40.0 } else { 12.0 };
    let x = monitor.position().x + (monitor.size().width as i32 - size.width as i32) / 2;
    let y = monitor.position().y + (top * scale) as i32;
    let _ = w.set_position(PhysicalPosition::new(x, y));
}

/// Buka popup: fokuskan kalau sudah ada, kalau belum buat dari konfigurasi.
/// `focus = false` untuk notifikasi otomatis: tidak boleh mencuri fokus keyboard.
fn open_with(app: &AppHandle, focus: bool) {
    if let Some(w) = app.get_webview_window(WINDOW) {
        if focus {
            let _ = w.set_focus();
        }
        return;
    }
    if let Some(cfg) = app.config().app.windows.first() {
        if let Ok(builder) = WebviewWindowBuilder::from_config(app, cfg) {
            if let Ok(w) = builder.focused(focus).build() {
                place_top(&w);
                let _ = w.show();
                if focus {
                    let _ = w.set_focus();
                }
            }
        }
    }
}

fn open(app: &AppHandle) {
    open_with(app, true);
}

/// Lagu baru terdeteksi: kalau popup sedang terbuka, segarkan isinya; kalau tidak dan
/// notifikasi aktif, munculkan seperti notifikasi.
fn on_new_track(app: &AppHandle) {
    if app.get_webview_window(WINDOW).is_some() {
        let _ = app.emit("now-playing", nowplaying::current());
    } else if NOTIFY.load(Ordering::Relaxed) {
        AUTO.store(true, Ordering::Relaxed);
        open_with(app, false);
    }
}

fn toggle(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(WINDOW) {
        let _ = w.destroy();
    } else if now_ms().saturating_sub(LAST_CLOSE.load(Ordering::Relaxed)) > 250 {
        open(app);
    }
}

/// Pertama kali jalan: nyalakan autostart (bisa dimatikan dari menu tray).
fn init_autostart(app: &AppHandle) {
    let Ok(dir) = app.path().app_config_dir() else {
        return;
    };
    let marker = dir.join("autostart-initialized");
    if marker.exists() {
        return;
    }
    let _ = app.autolaunch().enable();
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(marker, b"1");
}

/// File penanda "notifikasi lagu dimatikan" di folder konfigurasi app.
fn notify_marker(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("notify-off"))
}

pub fn run() {
    SESSION.store(now_ms(), Ordering::Relaxed);

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .plugin(tauri_plugin_drag::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if shortcut == &hotkey() && event.state() == ShortcutState::Pressed {
                        toggle(app);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            set_pinned,
            session_id,
            take_auto,
            now_playing
        ])
        .setup(|app| {
            // macOS: tanpa ikon di Dock, hanya menu bar.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            app.global_shortcut().register(hotkey())?;
            init_autostart(app.handle());

            let notify_on = !notify_marker(app.handle()).is_some_and(|m| m.exists());
            NOTIFY.store(notify_on, Ordering::Relaxed);
            nowplaying::start(app.handle().clone(), on_new_track);

            let autostart_on = app.autolaunch().is_enabled().unwrap_or(false);
            let open_item = MenuItem::with_id(app, "open", "Buka", true, None::<&str>)?;
            let autostart_item = CheckMenuItem::with_id(
                app,
                "autostart",
                "Jalankan saat startup",
                true,
                autostart_on,
                None::<&str>,
            )?;
            let notify_item = CheckMenuItem::with_id(
                app,
                "notify",
                "Notifikasi lagu",
                true,
                notify_on,
                None::<&str>,
            )?;
            let quit_item = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[&open_item, &notify_item, &autostart_item, &quit_item],
            )?;

            let autostart_check = autostart_item.clone();
            let notify_check = notify_item.clone();
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("ikon aplikasi hilang").clone())
                .tooltip("ImiFun")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "open" => open(app),
                    "autostart" => {
                        let manager = app.autolaunch();
                        let now_on = manager.is_enabled().unwrap_or(false);
                        let _ = if now_on { manager.disable() } else { manager.enable() };
                        let _ = autostart_check.set_checked(manager.is_enabled().unwrap_or(false));
                    }
                    "notify" => {
                        let on = !NOTIFY.load(Ordering::Relaxed);
                        NOTIFY.store(on, Ordering::Relaxed);
                        let _ = notify_check.set_checked(on);
                        if let Some(marker) = notify_marker(app) {
                            if on {
                                let _ = std::fs::remove_file(marker);
                            } else {
                                if let Some(dir) = marker.parent() {
                                    let _ = std::fs::create_dir_all(dir);
                                }
                                let _ = std::fs::write(marker, b"1");
                            }
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle(tray.app_handle());
                    }
                })
                .build(app)?;

            // Dijalankan otomatis saat login: diam di tray. Dijalankan manual: langsung tampil.
            if !std::env::args().any(|a| a == "--hidden") {
                open(app.handle());
            }

            Ok(())
        })
        .on_window_event(|window, event| match event {
            // Popup: tertutup saat kehilangan fokus, kecuali disematkan.
            WindowEvent::Focused(false) if !PINNED.load(Ordering::Relaxed) => {
                let _ = window.destroy();
            }
            WindowEvent::Destroyed => {
                LAST_CLOSE.store(now_ms(), Ordering::Relaxed);
                PINNED.store(false, Ordering::Relaxed);
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("ImiFun gagal dijalankan");

    app.run(|_app, event| {
        // Tanpa jendela tetap hidup di tray; hanya "Keluar" (kode keluar eksplisit) yang menutup.
        if let RunEvent::ExitRequested { api, code, .. } = event {
            if code.is_none() {
                api.prevent_exit();
            }
        }
    });
}
