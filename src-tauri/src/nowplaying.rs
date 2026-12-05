//! Membaca lagu yang sedang diputar dari sistem (Spotify, YouTube di browser, dll).
//!
//! Windows: SMTC, Linux: MPRIS, macOS: Music.app dan Spotify saja (tidak ada API publik
//! untuk browser). Hanya pendengar kecil di latar; webview baru dibuat saat ada lagu baru.

use std::sync::Mutex;

use futures::StreamExt;
use nowhear::{MediaEvent, MediaSource, MediaSourceBuilder};
use serde::Serialize;
use tauri::AppHandle;

#[derive(Clone, Serialize)]
pub struct NowPlaying {
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    /// URL https atau data URI; null kalau tidak ada.
    pub art: Option<String>,
    pub player: String,
}

static CURRENT: Mutex<Option<NowPlaying>> = Mutex::new(None);

pub fn current() -> Option<NowPlaying> {
    CURRENT.lock().ok().and_then(|g| g.clone())
}

/// Mulai mendengarkan. `on_new_track` dipanggil setiap ada lagu baru (bukan tiap update).
pub fn start(app: AppHandle, on_new_track: impl Fn(&AppHandle) + Send + 'static) {
    tauri::async_runtime::spawn(async move {
        let Ok(source) = MediaSourceBuilder::new().build().await else {
            return;
        };
        let Ok(mut stream) = source.event_stream().await else {
            return;
        };
        let mut last_key = String::new();

        while let Some(event) = stream.next().await {
            if let MediaEvent::TrackChanged { player_name, track } = event {
                if track.title.trim().is_empty() {
                    continue;
                }
                let artist = track.artist.join(", ");
                let key = format!("{player_name}|{}|{artist}", track.title);
                let art = track
                    .artwork
                    .as_ref()
                    .map(|a| a.to_uri().into_owned())
                    .filter(|u| u.starts_with("data:image") || u.starts_with("https:"));

                if let Ok(mut cur) = CURRENT.lock() {
                    *cur = Some(NowPlaying {
                        title: track.title.clone(),
                        artist,
                        album: track.album.clone(),
                        art,
                        player: player_name,
                    });
                }
                if key != last_key {
                    last_key = key;
                    on_new_track(&app);
                }
            }
        }
    });
}
