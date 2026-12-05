export type Media =
  | { kind: "yt"; id: string }
  | { kind: "sp"; type: string; id: string };

export type Meta = { title: string; thumb: string };

const YT_ID = /^[\w-]{11}$/;
const SP_TYPES = "track|album|playlist|episode|show|artist";

function parseYouTube(text: string): Media | null {
  if (YT_ID.test(text)) return { kind: "yt", id: text };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.slice(1).split("/")[0];
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = url.searchParams.get("v");
    if (!id) id = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1] ?? null;
  }
  return id && YT_ID.test(id) ? { kind: "yt", id } : null;
}

function parseSpotify(text: string): Media | null {
  const uri = text.match(new RegExp(`^spotify:(${SP_TYPES}):([0-9A-Za-z]{22})$`));
  if (uri) return { kind: "sp", type: uri[1], id: uri[2] };
  const web = text.match(
    new RegExp(`^(?:https?://)?open\\.spotify\\.com/(?:intl-[a-z-]+/)?(${SP_TYPES})/([0-9A-Za-z]{22})`),
  );
  return web ? { kind: "sp", type: web[1], id: web[2] } : null;
}

/** Link YouTube / Spotify (atau ID video polos) -> Media, selain itu null. */
export function parseMedia(input: string): Media | null {
  const text = input.trim();
  return parseSpotify(text) ?? parseYouTube(text);
}

export function mediaKey(m: Media): string {
  return m.kind === "yt" ? `yt:${m.id}` : `sp:${m.type}:${m.id}`;
}

export function pageUrl(m: Media): string {
  return m.kind === "yt"
    ? `https://www.youtube.com/watch?v=${m.id}`
    : `https://open.spotify.com/${m.type}/${m.id}`;
}

/**
 * YouTube menolak embed dari origin tauri://, jadi dibungkus halaman https di domain kita.
 * Spotify bisa di-embed langsung.
 */
export function embedUrl(m: Media): string {
  return m.kind === "yt"
    ? `https://imifun.imitech.id/player.html?v=${m.id}`
    : `https://open.spotify.com/embed/${m.type}/${m.id}?theme=0`;
}

export function fallbackThumb(m: Media): string {
  return m.kind === "yt" ? `https://i.ytimg.com/vi/${m.id}/mqdefault.jpg` : "";
}

export async function fetchMeta(m: Media): Promise<Meta> {
  const empty = { title: "", thumb: fallbackThumb(m) };
  try {
    const page = encodeURIComponent(pageUrl(m));
    const api =
      m.kind === "yt"
        ? `https://www.youtube.com/oembed?url=${page}&format=json`
        : `https://open.spotify.com/oembed?url=${page}`;
    const res = await fetch(api);
    if (!res.ok) return empty;
    const data = (await res.json()) as { title?: string; thumbnail_url?: string };
    return { title: data.title ?? "", thumb: data.thumbnail_url ?? empty.thumb };
  } catch {
    return empty;
  }
}
