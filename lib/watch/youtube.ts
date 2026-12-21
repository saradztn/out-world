const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"]);

export function extractYouTubeVideoId(input: string): string | null {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!ALLOWED_HOSTS.has(host)) return null;
    let id: string | null = null;
    if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] ?? null;
    else if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (/^\/(embed|shorts|live)\//.test(url.pathname)) id = url.pathname.split("/")[2] ?? null;
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function isYouTubeVideoId(value: string | null | undefined): value is string {
  return Boolean(value && VIDEO_ID.test(value));
}
