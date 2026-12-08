import { cfg } from "@/lib/config";
import { ffmpegStatus } from "@/lib/media";
import { ytdlpVersion } from "@/lib/sources/ytdlp";
import { AUDIO_EXT, VIDEO_EXT } from "@/lib/tools";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const s = { ...(await ffmpegStatus()), ytdlp: await ytdlpVersion() };
  const rows: [string, string][] = [
    ["FFmpeg", s.ffmpeg ?? "Not found — see README"], ["yt-dlp", s.ytdlp ?? "Not found — see README"], ["Max download size", `${cfg.maxDownloadMb} MB`], ["FFprobe", s.ffprobe ?? "Not found — see README"],
    ["Max upload size", `${cfg.maxUploadMb} MB`], ["Processing time limit", `${cfg.timeoutMs / 1000} s per job`],
    ["Concurrent jobs", String(cfg.concurrency)], ["Output retention", `${cfg.retentionMs / 60000} minutes`],
    ["Video inputs", VIDEO_EXT.join(", ")], ["Audio inputs", AUDIO_EXT.join(", ")], ["Database", "SQLite (job metadata only)"],
  ];
  return (
    <div className="space-y-6">
      <header><h1 className="text-2xl font-semibold tracking-tight">Settings &amp; info</h1><p className="text-sm text-gray-400">Limits come from environment variables (see .env.example).</p></header>
      {(!s.ffmpeg || !s.ffprobe || !s.ytdlp) && <p role="alert" className="card border-red-400/30 p-4 text-sm text-red-300">FFmpeg, FFprobe or yt-dlp was not found on PATH. Processing will fail until it is installed.</p>}
      <dl className="card divide-y divide-white/10">{rows.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-2 p-4 text-sm"><dt className="text-gray-400">{k}</dt><dd className="break-all">{v}</dd></div>)}</dl>
    </div>
  );
}
