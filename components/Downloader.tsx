"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Film, ImageIcon, Loader2, Music, Search, X } from "lucide-react";
import { JobDTO } from "@/lib/tools";
import { fmtBytes } from "@/lib/format";

type Info = { site: string; url: string; title: string; uploader?: string; duration?: number; thumbnail?: string; heights: number[]; audio: { id: string; ext: string; abr?: number; size?: number }[]; meta: [string, string][] };
type Mode = "video" | "audio" | "thumbnail";
const END = ["done", "failed", "cancelled"];

export default function Downloader({ onJob }: { onJob?: () => void }) {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("video");
  const [o, setO] = useState({ height: "best", container: "mp4", format: "mp3", bitrate: "192", source: "best" });
  const [job, setJob] = useState<JobDTO | null>(null);
  const [working, setWorking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (k: string, v: string) => setO((s) => ({ ...s, [k]: v }));

  async function analyze(e: React.FormEvent) {
    e.preventDefault(); clearTimeout(timer.current);
    setErr(""); setInfo(null); setJob(null); setBusy(true);
    try {
      const r = await fetch("/api/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const d = await r.json();
      if (!r.ok) setErr(d.error || "Could not read that link.");
      else { setInfo(d); setMode(d.heights.length ? "video" : "audio"); }
    } catch { setErr("Could not reach the server."); }
    setBusy(false);
  }
  async function poll(id: string) {
    try {
      const r = await fetch(`/api/jobs/${id}`, { cache: "no-store" });
      if (r.ok) { const j: JobDTO = await r.json(); setJob(j); if (END.includes(j.status)) { setWorking(false); onJob?.(); return; } }
    } catch {}
    timer.current = setTimeout(() => poll(id), 800);
  }
  async function start() {
    if (!info) return;
    setErr(""); setJob(null); setWorking(true);
    try {
      const r = await fetch("/api/download", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: info.url, title: info.title, site: info.site, mode, ...o }) });
      const d = await r.json();
      if (!r.ok) { setErr(d.error || "Could not start the download."); return setWorking(false); }
      poll(d.id);
    } catch { setErr("Could not reach the server."); setWorking(false); }
  }
  const ext = job?.outputName?.split(".").pop() || "";
  const src = job ? `/api/jobs/${job.id}/download?inline=1` : "";
  const MODES: [Mode, string, React.ElementType, boolean][] = info ? [["video", "Video", Film, info.heights.length > 0 || info.audio.length === 0], ["audio", "Audio", Music, true], ["thumbnail", "Thumbnail", ImageIcon, !!info.thumbnail]] : [];

  return (
    <div className="space-y-6">
      <form onSubmit={analyze} className="card flex flex-col gap-3 p-4 sm:flex-row">
        <label htmlFor="dl-url" className="sr-only">Video URL</label>
        <div className="relative flex-1"><Search size={16} className="pointer-events-none absolute left-3.5 top-3.5 text-gray-500" /><input id="dl-url" className="input !py-3 pl-10" placeholder="Paste a video link — YouTube, Instagram, LinkedIn or another site…" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus /></div>
        <button className="btn btn-primary !py-3" disabled={busy || !url.trim()}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}{busy ? "Checking…" : "Get formats"}</button>
      </form>
      <p className="-mt-3 px-1 text-xs text-gray-500">Only download content you own or have permission to save. Private, DRM-protected and sign-in-only media can&apos;t be downloaded.</p>
      {err && <p role="alert" className="card flex items-start gap-2 p-4 text-sm text-red-300"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{err}</p>}

      {info && (
        <div className="card space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            {info.thumbnail ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={info.thumbnail} alt="Video thumbnail" referrerPolicy="no-referrer" className="w-full rounded-xl" /> : <div className="grid aspect-video place-items-center rounded-xl bg-white/5 text-xs text-gray-500">No thumbnail</div>}
            <div className="min-w-0 space-y-2">
              <p className="text-xs uppercase tracking-wider text-indigo-300">{info.site}</p>
              <h2 className="text-lg font-semibold leading-snug">{info.title}</h2>
              <p className="text-sm text-gray-400">{[info.uploader, info.duration ? `${Math.floor(info.duration / 60)}:${String(Math.floor(info.duration % 60)).padStart(2, "0")}` : ""].filter(Boolean).join(" · ")}</p>
              <details className="text-sm text-gray-400"><summary className="cursor-pointer text-indigo-300">Details</summary>
                <dl className="mt-2 divide-y divide-white/10">{info.meta.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1.5"><dt>{k}</dt><dd className="text-right text-gray-200">{v}</dd></div>)}</dl></details>
            </div>
          </div>

          <div role="radiogroup" aria-label="Output type" className="grid grid-cols-3 gap-2">
            {MODES.map(([m, label, I, ok]) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={!ok} onClick={() => setMode(m)}
                className={`btn ${mode === m ? "btn-primary" : "btn-ghost"}`}><I size={16} />{label}</button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {mode === "video" && (<>
              <div><label htmlFor="o-h" className="mb-1.5 block text-sm text-gray-300">Resolution</label>
                <select id="o-h" className="input" value={o.height} onChange={(e) => set("height", e.target.value)}><option value="best">Best available</option>{info.heights.map((h) => <option key={h} value={h}>{h}p</option>)}</select></div>
              <div><label htmlFor="o-c" className="mb-1.5 block text-sm text-gray-300">Format</label>
                <select id="o-c" className="input" value={o.container} onChange={(e) => set("container", e.target.value)}><option value="mp4">MP4 (most compatible)</option><option value="mkv">MKV (fastest, no re-encode)</option></select></div>
            </>)}
            {mode === "audio" && (<>
              <div><label htmlFor="o-f" className="mb-1.5 block text-sm text-gray-300">Audio format</label>
                <select id="o-f" className="input" value={o.format} onChange={(e) => set("format", e.target.value)}><option value="mp3">MP3 (converted)</option><option value="m4a">M4A / AAC (converted)</option><option value="opus">Opus (converted)</option><option value="original">Original (no re-encoding)</option></select></div>
              {o.format === "original"
                ? <div><label htmlFor="o-s" className="mb-1.5 block text-sm text-gray-300">Source stream</label>
                    <select id="o-s" className="input" value={o.source} onChange={(e) => set("source", e.target.value)}><option value="best">Best available</option>{info.audio.map((a) => <option key={a.id} value={a.id}>{a.ext}{a.abr ? ` · ${a.abr} kbps` : ""}{a.size ? ` · ${fmtBytes(a.size)}` : ""}</option>)}</select></div>
                : <div><label htmlFor="o-b" className="mb-1.5 block text-sm text-gray-300">Bitrate</label>
                    <select id="o-b" className="input" value={o.bitrate} onChange={(e) => set("bitrate", e.target.value)}>{["96", "128", "192", "256", "320"].map((b) => <option key={b} value={b}>{b} kbps</option>)}</select></div>}
            </>)}
            {mode === "thumbnail" && <p className="text-sm text-gray-400 sm:col-span-2">Saves the video&apos;s thumbnail as a JPEG.</p>}
          </div>
          {mode === "video" && o.container === "mp4" && <p className="text-xs text-gray-500">MP4 is re-encoded only when the source isn&apos;t already H.264/AAC, which can take longer for high resolutions.</p>}

          <button className="btn btn-primary w-full sm:w-auto" onClick={start} disabled={working}>{working ? <><Loader2 size={16} className="animate-spin" />Working…</> : <><Download size={16} />Download</>}</button>

          {job && (
            <div aria-live="polite" className="border-t border-white/10 pt-5">
              {(job.status === "queued" || job.status === "processing") && (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm"><span>{job.status === "queued" ? "Waiting in queue…" : job.stage === "converting" ? "Converting…" : "Downloading…"}</span><span>{job.progress}%</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-indigo-400 transition-all" style={{ width: `${Math.max(job.progress, 3)}%` }} /></div>
                  <button type="button" className="btn btn-ghost" onClick={() => fetch(`/api/jobs/${job.id}`, { method: "DELETE" })}><X size={15} />Cancel</button>
                </div>
              )}
              {job.status === "failed" && <p role="alert" className="flex items-start gap-2 text-sm text-red-300"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{job.error}</p>}
              {job.status === "cancelled" && <p className="text-sm text-gray-400">Download cancelled.</p>}
              {job.status === "done" && job.outputName && (
                <div className="space-y-4">
                  <p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} />Ready</p>
                  {["mp4", "webm"].includes(ext) && <video controls className="max-h-80 w-full rounded-xl bg-black" src={src} />}
                  {["mp3", "m4a", "ogg", "opus", "wav", "flac"].includes(ext) && <audio controls className="w-full" src={src} />}
                  {["jpg", "png"].includes(ext) && /* eslint-disable-next-line @next/next/no-img-element */ <img alt="Thumbnail" className="max-h-60 rounded-xl" src={src} />}
                  <p className="break-all text-sm text-gray-400">{job.outputName} · {job.outputSize ? fmtBytes(job.outputSize) : ""}</p>
                  <a className="btn btn-primary" href={`/api/jobs/${job.id}/download`}><Download size={16} />Save file</a>
                  <p className="text-xs text-gray-500">Removed from the server automatically after the retention period.</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
