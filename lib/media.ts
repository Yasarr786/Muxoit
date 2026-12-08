import { execFile } from "child_process";
import { promisify } from "util";
import { cfg } from "./config";
import { Tool } from "./tools";
import { fmtBytes, fmtDur } from "./format";
const exec = promisify(execFile);

export class UserError extends Error {
  constructor(msg: string, public status = 400) { super(msg); }
}
export type Probe = {
  format: { duration?: string; size?: string; bit_rate?: string; format_long_name?: string; tags?: Record<string, string> };
  streams: { codec_type: string; codec_name?: string; width?: number; height?: number; r_frame_rate?: string; sample_rate?: string; channels?: number; bit_rate?: string }[];
};

export async function probe(file: string): Promise<Probe> {
  try {
    const { stdout } = await exec(cfg.ffprobe, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], { timeout: 30000, maxBuffer: 8e6, windowsHide: true });
    const p = JSON.parse(stdout) as Probe;
    if (!p.streams?.length) throw new Error("no streams");
    return p;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new UserError("FFprobe is not installed or not on PATH. See the README to install FFmpeg.", 503);
    throw new UserError("This file could not be read as media. It may be corrupt or an unsupported format.");
  }
}

export async function ffmpegStatus() {
  const check = async (bin: string) => { try { const { stdout } = await exec(bin, ["-version"], { timeout: 8000, windowsHide: true }); return stdout.split("\n")[0]; } catch { return null; } };
  return { ffmpeg: await check(cfg.ffmpeg), ffprobe: await check(cfg.ffprobe) };
}

export function validateParams(tool: Tool, raw: unknown) {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const f of tool.fields) {
    const v = String(src[f.name] ?? f.def).trim();
    if (f.type === "select") {
      if (!f.options!.some((o) => o.v === v)) throw new UserError(`Invalid value for "${f.label}".`);
      out[f.name] = v;
    } else {
      const n = Number(v);
      if (v === "" || !Number.isFinite(n) || n < (f.min ?? 0) || n > (f.max ?? 1e6)) throw new UserError(`"${f.label}" must be a number between ${f.min ?? 0} and ${f.max ?? 1e6}.`);
      out[f.name] = String(n);
    }
  }
  return out;
}

function audioCodec(fmt: string, br: string) {
  const b = `${br}k`;
  switch (fmt) {
    case "mp3": return { ext: "mp3", a: ["-c:a", "libmp3lame", "-b:a", b] };
    case "m4a": return { ext: "m4a", a: ["-c:a", "aac", "-b:a", b] };
    case "ogg": return { ext: "ogg", a: ["-c:a", "libvorbis", "-b:a", b] };
    case "opus": return { ext: "opus", a: ["-c:a", "libopus", "-b:a", b] };
    case "wav": return { ext: "wav", a: ["-c:a", "pcm_s16le"] };
    case "flac": return { ext: "flac", a: ["-c:a", "flac"] };
  }
  throw new UserError("Unsupported audio format.");
}

/** Builds a fixed FFmpeg argument array from validated values only (never a shell string). */
export function plan(tool: Tool, p: Record<string, string>, inp: string, outBase: string, meta: Probe) {
  const total = Number(meta.format.duration) || 0;
  const base = ["-hide_banner", "-nostdin", "-y", "-progress", "pipe:1", "-nostats"];
  const crf = ({ high: "22", medium: "28", low: "33" } as Record<string, string>)[p.quality] ?? "28";
  const scale = (h?: string) => (h && h !== "0" ? `scale=-2:min(ih\\,${h})` : "scale=trunc(iw/2)*2:trunc(ih/2)*2");
  const h264 = (vf: string) => ["-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", crf, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k"];
  const done = (ext: string, pre: string[], post: string[], dur = total) => ({ ext, dur, args: [...base, ...pre, "-i", inp, ...post, `${outBase}.${ext}`] });

  switch (tool.id) {
    case "compress-video": return done("mp4", [], [...h264(scale(p.height)), "-movflags", "+faststart"]);
    case "convert-video":
      if (p.format === "webm") return done("webm", [], ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", ({ high: "30", medium: "36", low: "42" } as Record<string, string>)[p.quality], "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-c:a", "libopus", "-b:a", "128k"]);
      return done(p.format, [], [...h264(scale()), ...(p.format === "mp4" ? ["-movflags", "+faststart"] : [])]);
    case "trim-video": {
      const s = Number(p.start), e = Number(p.end);
      if (e <= s) throw new UserError("End time must be greater than start time.");
      if (total && s >= total) throw new UserError(`Start time is beyond the video duration (${fmtDur(total)}).`);
      const len = total ? Math.min(e, total) - s : e - s;
      return done("mp4", ["-ss", String(s)], ["-t", String(len), ...h264(scale()), "-movflags", "+faststart"], len);
    }
    case "video-thumbnail": {
      const t = Number(p.time);
      if (total && t >= total) throw new UserError(`Timestamp is beyond the video duration (${fmtDur(total)}).`);
      return done(p.format, ["-ss", String(t)], ["-frames:v", "1", ...(p.format === "jpg" ? ["-q:v", "2"] : [])], 0);
    }
    case "extract-audio":
    case "convert-audio":
    case "compress-audio": {
      const c = audioCodec(p.format, p.bitrate);
      return done(c.ext, [], ["-vn", ...c.a]);
    }
  }
  throw new UserError("This tool does not run FFmpeg.");
}

export function summarize(m: Probe): [string, string][] {
  const rows: [string, string][] = [];
  const f = m.format;
  if (f.format_long_name) rows.push(["Container", f.format_long_name]);
  if (f.duration) rows.push(["Duration", fmtDur(Number(f.duration))]);
  if (f.size) rows.push(["File size", fmtBytes(Number(f.size))]);
  if (f.bit_rate) rows.push(["Overall bitrate", `${Math.round(Number(f.bit_rate) / 1000)} kbps`]);
  m.streams.forEach((s, i) => {
    if (s.codec_type === "video") {
      const [a, b] = (s.r_frame_rate || "0/1").split("/").map(Number);
      const fps = b ? `${(a / b).toFixed(2)} fps` : "";
      rows.push([`Video stream ${i}`, [s.codec_name, s.width && `${s.width}×${s.height}`, fps].filter(Boolean).join(" · ")]);
    } else if (s.codec_type === "audio") {
      rows.push([`Audio stream ${i}`, [s.codec_name, s.sample_rate && `${s.sample_rate} Hz`, s.channels && `${s.channels} ch`, s.bit_rate && `${Math.round(Number(s.bit_rate) / 1000)} kbps`].filter(Boolean).join(" · ")]);
    }
  });
  const tags = Object.fromEntries(Object.entries(f.tags || {}).map(([k, v]) => [k.toLowerCase(), v]));
  for (const k of ["title", "artist", "album", "genre", "date"]) if (tags[k]) rows.push([k[0].toUpperCase() + k.slice(1), String(tags[k]).slice(0, 200)]);
  return rows;
}

/** Conversion step for downloaded media: builds an FFmpeg plan from the raw retrieved file. */
export function planDownload(mode: "video" | "audio", p: Record<string, string>, raw: string, outBase: string, meta: Probe) {
  const dur = Number(meta.format.duration) || 0;
  const base = ["-hide_banner", "-nostdin", "-y", "-progress", "pipe:1", "-nostats"];
  const v = meta.streams.find((s) => s.codec_type === "video"), a = meta.streams.find((s) => s.codec_type === "audio");
  const finish = (ext: string, args: string[]) => ({ ext, dur, args: [...base, "-i", raw, ...args, `${outBase}.${ext}`] });
  if (mode === "video") {
    if (!v) throw new UserError("The downloaded file has no video stream.");
    const maps = ["-map", "0:v:0", "-map", "0:a:0?"];
    if (p.container === "mkv") return finish("mkv", [...maps, "-c", "copy"]);
    const copyOk = v.codec_name === "h264" && (!a || a.codec_name === "aac");
    return finish("mp4", [...maps, ...(copyOk ? ["-c", "copy"] : ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k"]), "-movflags", "+faststart"]);
  }
  if (!a) throw new UserError("The downloaded file has no audio stream.");
  if (p.format === "original") {
    const ext = ({ aac: "m4a", mp3: "mp3", opus: "opus", vorbis: "ogg", flac: "flac" } as Record<string, string>)[a.codec_name || ""];
    if (!ext) throw new UserError(`The original audio codec (${a.codec_name}) can't be saved on its own. Choose MP3 instead.`);
    return finish(ext, ["-vn", "-map", "0:a:0", "-c:a", "copy"]);
  }
  const c = audioCodec(p.format, p.bitrate);
  return finish(c.ext, ["-vn", "-map", "0:a:0", ...c.a]);
}
