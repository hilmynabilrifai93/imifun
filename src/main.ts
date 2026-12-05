import "./style.css";
import {
  embedUrl,
  fallbackThumb,
  fetchMeta,
  mediaKey,
  parseMedia,
  type Media,
} from "./media";
import { add as addToShelf, setDropActive } from "./shelf";

type Recent = { media: Media; title: string; thumb: string };
type Tab = "now" | "play" | "shelf";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLInputElement>("url");
const stage = $("stage");
const player = $<HTMLIFrameElement>("player");
const titleEl = $("title");
const recentEl = $("recent");

const KEY = "imifun.recent.v2";
const MAX = 5;

const inTauri = "__TAURI_INTERNALS__" in window;
let pinned = false;

// ---------- window ----------

async function closeWindow() {
  if (!inTauri) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().destroy();
}

/** Disematkan = tidak hilang saat kehilangan fokus (perlu untuk drag file dari aplikasi lain). */
async function setPinned(on: boolean) {
  pinned = on;
  if (!inTauri) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("set_pinned", { pinned: on });
}

// Tinggi window mengikuti isi kartu (lebar tetap), tumbuh ke bawah dari posisi atas.
const WIDTH = 420;
const card = document.querySelector<HTMLElement>(".card")!;
if (inTauri) {
  void import("@tauri-apps/api/window").then(({ getCurrentWindow, LogicalSize }) => {
    const win = getCurrentWindow();
    let last = 0;
    new ResizeObserver(() => {
      const h = Math.ceil(card.getBoundingClientRect().height) + 20; // + padding body
      if (h !== last) {
        last = h;
        void win.setSize(new LogicalSize(WIDTH, h));
      }
    }).observe(card);
  });
}

// ---------- tab ----------

function setTab(tab: Tab) {
  document.querySelectorAll<HTMLButtonElement>(".tab").forEach((b) => {
    b.classList.toggle("on", b.dataset.tab === tab);
    b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  });
  $("pane-now").hidden = tab !== "now";
  $("pane-play").hidden = tab !== "play";
  $("pane-shelf").hidden = tab !== "shelf";
  // Rak otomatis disematkan; Putar kembali ke perilaku popup biasa.
  void setPinned(tab === "shelf");
  if (tab === "play") input.focus();
}

document.querySelectorAll<HTMLButtonElement>(".tab").forEach((b) =>
  b.addEventListener("click", () => setTab(b.dataset.tab as Tab)),
);

// ---------- sedang diputar ----------

type NowPlaying = { title: string; artist: string; album: string | null; art: string | null; player: string };

function showNow(np: NowPlaying | null) {
  $("tab-now").hidden = !np;
  if (!np) return;
  $("np-title").textContent = np.title;
  $("np-artist").textContent = np.artist;
  $("np-player").textContent = np.player;
  const art = $<HTMLImageElement>("np-art");
  art.hidden = !np.art;
  if (np.art) art.src = np.art;
}

// Popup yang muncul sendiri karena ada lagu baru menutup sendiri, kecuali pengguna mulai memakainya.
let closeTimer: number | undefined;
function armAutoClose(ms: number) {
  window.clearTimeout(closeTimer);
  closeTimer = window.setTimeout(() => void closeWindow(), ms);
}
function cancelAutoClose() {
  window.clearTimeout(closeTimer);
  closeTimer = undefined;
}

async function initNow() {
  if (!inTauri) return;
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");

  showNow(await invoke<NowPlaying | null>("now_playing"));
  await listen<NowPlaying | null>("now-playing", (e) => showNow(e.payload));

  if (await invoke<boolean>("take_auto")) {
    setTab("now");
    armAutoClose(7000);
    card.addEventListener("pointerenter", cancelAutoClose);
    card.addEventListener("pointerleave", () => armAutoClose(2500));
    window.addEventListener("keydown", cancelAutoClose, { once: true });
    window.addEventListener("pointerdown", cancelAutoClose, { once: true });
  }
}

// ---------- putar ----------

function loadRecent(): Recent[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Recent[];
  } catch {
    return [];
  }
}

function saveRecent(item: Recent) {
  const k = mediaKey(item.media);
  const list = [item, ...loadRecent().filter((x) => mediaKey(x.media) !== k)].slice(0, MAX);
  localStorage.setItem(KEY, JSON.stringify(list));
  renderRecent();
}

function renderRecent() {
  recentEl.replaceChildren(
    ...loadRecent().map((item) => {
      const li = document.createElement("li");
      const img = document.createElement("img");
      img.src = item.thumb;
      img.alt = "";
      const tag = document.createElement("i");
      tag.className = item.media.kind;
      const span = document.createElement("span");
      span.textContent = item.title || (item.media.kind === "yt" ? "YouTube" : "Spotify");
      li.append(img, span, tag);
      li.addEventListener("click", () => void play(item.media));
      return li;
    }),
  );
}

async function play(media: Media) {
  input.value = "";
  player.className = media.kind;
  player.src = embedUrl(media);
  stage.hidden = false;
  titleEl.textContent = "";
  const meta = await fetchMeta(media);
  titleEl.textContent = meta.title;
  saveRecent({ media, title: meta.title, thumb: meta.thumb || fallbackThumb(media) });
}

function stop() {
  player.src = "about:blank";
  stage.hidden = true;
}

function submit() {
  const media = parseMedia(input.value);
  if (media) void play(media);
  else input.classList.add("bad");
}

input.addEventListener("input", () => {
  input.classList.remove("bad");
  if (parseMedia(input.value)) submit();
});
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") submit();
});

// ---------- global ----------

$("close").addEventListener("click", () => void closeWindow());
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") void closeWindow();
});

if (inTauri) {
  // Window kehilangan fokus = popup disembunyikan: hentikan suara (kecuali disematkan).
  // Fokus ke dalam iframe player tidak memicu ini, hanya perpindahan antar window OS.
  void import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
    getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      if (focused) {
        if (!pinned) input.focus();
      } else if (!pinned) {
        stop();
      }
    }),
  );

  // File yang di-drop ke popup masuk rak.
  void import("@tauri-apps/api/webview").then(({ getCurrentWebview }) =>
    getCurrentWebview().onDragDropEvent((event) => {
      const p = event.payload;
      if (p.type === "enter") {
        setTab("shelf");
        setDropActive(true);
      } else if (p.type === "leave") {
        setDropActive(false);
      } else if (p.type === "drop") {
        setDropActive(false);
        addToShelf(p.paths);
      }
    }),
  );
}

renderRecent();
void initNow();
input.focus();
