export interface VideoRef {
  youtubeId: string | null;
  vimeoId: string | null;
  url: string | null;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{5,12}$/;

/**
 * What a person typed for a video: a YouTube link, a Vimeo link, a bare id, or any other http(s) link. `null` when it
 * is none of those. The ids are what the player is built from, so they are checked to be only what an id can be.
 */
export function parseVideo(input: string): VideoRef | null {
  const text = input.trim();
  if (!text) return null;
  if (YOUTUBE_ID.test(text)) return { youtubeId: text, vimeoId: null, url: null };
  if (VIMEO_ID.test(text)) return { youtubeId: null, vimeoId: text, url: null };

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");

  if (host === "youtu.be") {
    const id = url.pathname.slice(1);
    return YOUTUBE_ID.test(id) ? { youtubeId: id, vimeoId: null, url: null } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? "";
    return YOUTUBE_ID.test(id) ? { youtubeId: id, vimeoId: null, url: null } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.match(/(\d{5,12})\/?$/)?.[1] ?? "";
    return VIMEO_ID.test(id) ? { youtubeId: null, vimeoId: id, url: null } : null;
  }
  return { youtubeId: null, vimeoId: null, url: url.toString() };
}
