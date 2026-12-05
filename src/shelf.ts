/**
 * Rak file sementara: file di-drop ke popup, bisa di-drag keluar ke aplikasi lain.
 * Hanya menyimpan path (file tidak disalin) dan hilang saat ImiFun ditutup.
 */
type Entry = { path: string; name: string };

const entries: Entry[] = [];

// Popup dihancurkan saat tertutup (hemat RAM), jadi rak disimpan per sesi ImiFun:
// kembali muncul saat popup dibuka lagi, kosong setelah ImiFun dijalankan ulang.
const STORE = "imifun.shelf";
const inTauri = "__TAURI_INTERNALS__" in window;

async function currentSession(): Promise<number> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<number>("session_id");
}

async function persist() {
  if (!inTauri) return;
  localStorage.setItem(STORE, JSON.stringify({ session: await currentSession(), entries }));
}

async function restore() {
  if (!inTauri) return;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as {
      session: number;
      entries: Entry[];
    } | null;
    if (saved && saved.session === (await currentSession())) {
      entries.push(...saved.entries);
      render();
    } else {
      localStorage.removeItem(STORE);
    }
  } catch {
    localStorage.removeItem(STORE);
  }
}

const listEl = document.getElementById("files") as HTMLUListElement;
const clearEl = document.getElementById("clear") as HTMLButtonElement;
const dropEl = document.getElementById("drop") as HTMLElement;

const baseName = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;
const extOf = (n: string) => (n.includes(".") ? n.split(".").pop()!.slice(0, 4).toUpperCase() : "FILE");

/** Gambar kecil yang ikut terseret saat drag (PNG base64, diminta plugin drag). */
function dragIcon(label: string): string {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0a84ff";
  g.beginPath();
  g.roundRect(4, 4, 56, 56, 12);
  g.fill();
  g.fillStyle = "#fff";
  g.font = "bold 16px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 32, 33);
  return c.toDataURL("image/png");
}

async function startDrag(path: string, name: string) {
  const { startDrag } = await import("@crabnebula/tauri-plugin-drag");
  await startDrag({ item: [path], icon: dragIcon(extOf(name)) });
}

async function reveal(path: string) {
  const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
  await revealItemInDir(path);
}

function render() {
  clearEl.hidden = entries.length === 0;
  dropEl.classList.toggle("empty", entries.length === 0);
  listEl.replaceChildren(
    ...entries.map((e) => {
      const li = document.createElement("li");
      li.title = e.path;

      const badge = document.createElement("b");
      badge.textContent = extOf(e.name);
      const name = document.createElement("span");
      name.textContent = e.name;

      const show = document.createElement("button");
      show.textContent = "⌕";
      show.title = "Buka lokasi";
      show.addEventListener("mousedown", (ev) => ev.stopPropagation());
      show.addEventListener("click", () => void reveal(e.path));

      const del = document.createElement("button");
      del.textContent = "×";
      del.title = "Hapus dari rak";
      del.addEventListener("mousedown", (ev) => ev.stopPropagation());
      del.addEventListener("click", () => remove(e.path));

      // Tahan dan seret baris untuk memindahkan file ke aplikasi lain.
      li.addEventListener("mousedown", (ev) => {
        if (ev.button === 0) void startDrag(e.path, e.name);
      });

      li.append(badge, name, show, del);
      return li;
    }),
  );
}

export function add(paths: string[]) {
  for (const path of paths) {
    if (!entries.some((e) => e.path === path)) entries.push({ path, name: baseName(path) });
  }
  render();
  void persist();
}

function remove(path: string) {
  const i = entries.findIndex((e) => e.path === path);
  if (i >= 0) entries.splice(i, 1);
  render();
  void persist();
}

clearEl.addEventListener("click", () => {
  entries.length = 0;
  render();
  void persist();
});

export function setDropActive(on: boolean) {
  dropEl.classList.toggle("over", on);
}

render();
void restore();
