import { UserError } from "../media";

export type Adapter = { id: string; site: string; hosts: RegExp; normalize?: (u: URL) => string; authHint?: string };
export type SourceInfo = { adapter: string; site: string; url: string; title: string; uploader?: string; duration?: number; thumbnail?: string; heights: number[]; audio: { id: string; ext: string; abr?: number; size?: number }[]; meta: [string, string][] };

const stripQuery = (u: URL) => u.origin + u.pathname;
const hint = (s: string) => `${s} usually needs a signed-in account for this link. muxoit never collects passwords or cookies, so only publicly viewable posts can work.`;

/** Add a new site by adding an adapter here (most sites work through the generic fallback). */
export const ADAPTERS: Adapter[] = [
  {
    id: "youtube", site: "YouTube", hosts: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/,
    normalize(u) {
      const parts = u.pathname.split("/").filter(Boolean);
      const id = u.hostname.endsWith("youtu.be") ? parts[0] : u.searchParams.get("v") || (["shorts", "live", "embed"].includes(parts[0]) ? parts[1] : "");
      if (!id || !/^[\w-]{11}$/.test(id)) throw new UserError("Paste a link to a single YouTube video (watch, shorts, live or youtu.be).");
      return `https://www.youtube.com/watch?v=${id}`;
    },
  },
  { id: "instagram", site: "Instagram", hosts: /(^|\.)instagram\.com$/, normalize: stripQuery, authHint: hint("Instagram") },
  { id: "linkedin", site: "LinkedIn", hosts: /(^|\.)linkedin\.com$/, normalize: stripQuery, authHint: hint("LinkedIn") },
];
const GENERIC: Adapter = { id: "generic", site: "Web", hosts: /./ };

export function pickAdapter(u: URL): Adapter {
  const h = u.hostname.toLowerCase();
  const ad = ADAPTERS.find((a) => a.hosts.test(h));
  if (ad) return ad;
  if (process.env.DISABLE_GENERIC === "1") throw new UserError("Only YouTube, Instagram and LinkedIn links are enabled.");
  return GENERIC;
}
export const canonicalUrl = (ad: Adapter, u: URL) => (ad.normalize ? ad.normalize(u) : u.href);
export const adapterById = (id: string) => ADAPTERS.find((a) => a.id === id) ?? GENERIC;

export function summarizeInfo(raw: any, ad: Adapter, url: string): SourceInfo {
  if (raw?._type === "playlist") throw new UserError("Playlists aren't supported. Paste a single video link.");
  if (raw?.is_live) throw new UserError("Live streams aren't supported.");
  const fmts: any[] = Array.isArray(raw?.formats) ? raw.formats : [];
  const hasV = (f: { vcodec?: string }) => !!f.vcodec && f.vcodec !== "none";
  const heights = Array.from(new Set(fmts.filter((f) => hasV(f) && f.height).map((f) => Number(f.height)))).sort((a, b) => b - a);
  const audio = fmts.filter((f) => !hasV(f) && f.acodec && f.acodec !== "none" && /^[\w][\w.-]{0,39}$/.test(String(f.format_id)))
    .map((f) => ({ id: String(f.format_id), ext: String(f.ext), abr: f.abr ? Math.round(f.abr) : undefined, size: f.filesize || f.filesize_approx || undefined }))
    .sort((a, b) => (b.abr ?? 0) - (a.abr ?? 0)).slice(0, 8);
  if (!heights.length && !audio.length && !fmts.some((f) => f.acodec && f.acodec !== "none") && !raw?.url) throw new UserError("No downloadable media was found at that link.");
  let thumbnail: string | undefined;
  try { const t = new URL(String(raw.thumbnail)); if (t.protocol === "https:") thumbnail = t.href; } catch {}
  const site = ad.id === "generic" ? (raw.extractor_key && raw.extractor_key !== "Generic" ? String(raw.extractor_key) : new URL(url).hostname) : ad.site;
  const d = String(raw.upload_date || "");
  const meta: [string, string][] = [["Site", site]];
  if (raw.uploader || raw.channel) meta.push(["Uploader", String(raw.uploader || raw.channel).slice(0, 100)]);
  if (raw.duration) meta.push(["Duration", `${Math.floor(raw.duration / 60)}:${String(Math.floor(raw.duration % 60)).padStart(2, "0")}`]);
  if (/^\d{8}$/.test(d)) meta.push(["Uploaded", `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`]);
  if (typeof raw.view_count === "number") meta.push(["Views", raw.view_count.toLocaleString("en-US")]);
  if (heights.length) meta.push(["Resolutions", heights.map((h) => `${h}p`).join(", ")]);
  if (audio.length) meta.push(["Audio streams", audio.map((a) => `${a.ext}${a.abr ? ` ${a.abr}k` : ""}`).join(", ")]);
  return { adapter: ad.id, site, url, title: String(raw.title || raw.id || "Untitled").slice(0, 200), uploader: raw.uploader ? String(raw.uploader).slice(0, 100) : undefined, duration: raw.duration || undefined, thumbnail, heights, audio, meta };
}
