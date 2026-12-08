import path from "path";
export const cfg = {
  storage: path.resolve(process.env.STORAGE_DIR || "./storage"),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 200),
  timeoutMs: Number(process.env.JOB_TIMEOUT_SEC || 600) * 1000,
  concurrency: Number(process.env.MAX_CONCURRENT_JOBS || 2),
  retentionMs: Number(process.env.RETENTION_MINUTES || 60) * 60000,
  ffmpeg: process.env.FFMPEG_PATH || "ffmpeg",
  ytdlp: process.env.YTDLP_PATH || "yt-dlp",
  maxDownloadMb: Number(process.env.MAX_DOWNLOAD_MB || 500),
  ffprobe: process.env.FFPROBE_PATH || "ffprobe",
};
export const dirs = { up: path.join(cfg.storage, "uploads"), out: path.join(cfg.storage, "outputs"), work: path.join(cfg.storage, "work") };
