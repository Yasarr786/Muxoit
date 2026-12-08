// Source retrieval engine (yt-dlp). Knows nothing about conversion; FFmpeg steps live in lib/media.ts.
import { execFile } from "child_process";
import path from "path";
import { promisify } from "util";
import { cfg } from "../config";
import { UserError } from "../media";
import type { Adapter } from "./index";
const exec = promisify(execFile);

const ffloc = () => (/[\\/]/.test(cfg.ffmpeg) ? ["--ffmpeg-location", cfg.ffmpeg] : []);

export function friendlyError(err: string, ad?: Adapter): string {
  const e = err.toLowerCase();
  if (/not a bot/.test(e)) return "The site blocked this request with a bot check. Update yt-dlp and try again later. muxoit does not use cookies or accounts.";
  if (/\bdrm\b/.test(e)) return "This media is DRM-protected and can't be downloaded.";
  if (/private video|sign in|log in|login|logged-in|authentication|cookies|restricted video|confirm your age|age-restricted|not available to you|empty media response/.test(e))
    return ad?.authHint ?? "This content isn't publicly accessible (private, age-restricted or sign-in required). muxoit doesn't use account credentials.";
  if (/unsupported url/.test(e)) return "This website or link type isn't supported.";
  if (/429|too many requests|rate-limit/.test(e)) return "The site is rate-limiting requests. Try again later.";
  if (/video unavailable|has been removed|does not exist|http error 404|not found/.test(e)) return "This video is unavailable or was removed.";
  if (/name or service not known|getaddrinfo|timed out|connection|network is unreachable|unable to download webpage/.test(e)) return "Could not reach the site. Check your internet connection.";
  const line = err.split("\n").filter((l) => l.startsWith("ERROR:")).pop()?.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, "") ?? "";
  return (line.split(cfg.storage).join("[storage]").slice(0, 200)) || "The download failed.";
}

export async function getInfo(url: string, ad: Adapter): Promise<any> {
  try {
    const { stdout } = await exec(cfg.ytdlp, ["--ignore-config", "--no-playlist", "--no-warnings", "--no-colors", "--socket-timeout", "20", ...ffloc(), "-J", "--", url], { timeout: 60000, maxBuffer: 32e6, windowsHide: true });
    return JSON.parse(stdout);
  } catch (e) {
    const x = e as NodeJS.ErrnoException & { stderr?: string; killed?: boolean };
    if (x.code === "ENOENT") throw new UserError("yt-dlp is not installed or not on PATH. See the README.", 503);
    if (x.killed) throw new UserError("The site took too long to respond.", 504);
    throw new UserError(friendlyError(x.stderr || "", ad), 422);
  }
}

export function selector(mode: "video" | "audio", p: Record<string, string>) {
  if (mode === "audio") return p.format === "original" && p.source !== "best" ? p.source : "ba/b";
  const h = p.height === "best" ? "" : `[height<=${p.height}]`;
  return p.container === "mp4" ? `bv*[vcodec^=avc1]${h}+ba[ext=m4a]/bv*${h}+ba/b${h}` : `bv*${h}+ba/b${h}`;
}

export function downloadArgs(url: string, mode: "video" | "audio" | "thumbnail", p: Record<string, string>, work: string) {
  const common = ["--ignore-config", "--no-playlist", "--no-warnings", "--no-colors", "--newline", "--no-mtime", "--socket-timeout", "20", "--retries", "3", "--max-filesize", `${cfg.maxDownloadMb}M`, ...ffloc(), "-o", path.join(work, "raw.%(ext)s")];
  if (mode === "thumbnail") return [...common, "--skip-download", "--write-thumbnail", "--convert-thumbnails", "jpg", "--", url];
  return [...common, "--progress-template", "download:PROG %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s", "-f", selector(mode, p), "--merge-output-format", "mkv", "--", url];
}

export async function ytdlpVersion() {
  try { return (await exec(cfg.ytdlp, ["--version"], { timeout: 8000, windowsHide: true })).stdout.trim(); } catch { return null; }
}
