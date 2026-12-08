"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Loader2, UploadCloud, X } from "lucide-react";
import { JobDTO, Tool } from "@/lib/tools";
import { fmtBytes } from "@/lib/format";

const END = ["done", "failed", "cancelled"];

export default function ToolRunner({ tool, exts, maxMb }: { tool: Tool; exts: string[]; maxMb: number }) {
  const [file, setFile] = useState<File | null>(null);
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(tool.fields.map((f) => [f.name, f.def])));
  const [job, setJob] = useState<JobDTO | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  function pick(f?: File | null) {
    if (!f) return;
    setErr(""); setJob(null);
    const ext = f.name.split(".").pop()?.toLowerCase() || "";
    if (!exts.includes(ext)) return setErr(`".${ext}" is not supported here. Use: ${exts.join(", ")}.`);
    if (f.size > maxMb * 1048576) return setErr(`File is larger than the ${maxMb} MB limit.`);
    setFile(f);
  }
  async function poll(id: string) {
    try {
      const r = await fetch(`/api/jobs/${id}`, { cache: "no-store" });
      if (r.ok) { const j: JobDTO = await r.json(); setJob(j); if (END.includes(j.status)) return setBusy(false); }
    } catch {}
    timer.current = setTimeout(() => poll(id), 700);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setErr("Choose a file first.");
    setErr(""); setJob(null); setBusy(true);
    const fd = new FormData();
    fd.append("tool", tool.id); fd.append("params", JSON.stringify(vals)); fd.append("file", file);
    try {
      const r = await fetch("/api/jobs", { method: "POST", body: fd });
      const d = await r.json();
      if (!r.ok) { setErr(d.error || "Upload failed."); return setBusy(false); }
      poll(d.id);
    } catch { setErr("Could not reach the server."); setBusy(false); }
  }
  const cancel = () => job && fetch(`/api/jobs/${job.id}`, { method: "DELETE" });
  const ext = job?.outputName?.split(".").pop() || "";
  const src = job ? `/api/jobs/${job.id}/download?inline=1` : "";

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <form onSubmit={submit} className="card space-y-5 p-5 lg:col-span-2">
        <div>
          <input ref={input} id="file" type="file" className="sr-only" accept={exts.map((x) => "." + x).join(",")} onChange={(e) => pick(e.target.files?.[0])} />
          <label htmlFor="file" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${drag ? "border-indigo-400 bg-indigo-500/10" : "border-white/15 hover:border-white/30"}`}>
            <UploadCloud className="text-indigo-300" />
            {file ? <span className="break-all text-sm font-medium">{file.name} <span className="text-gray-400">({fmtBytes(file.size)})</span></span> : <span className="text-sm">Drop a file here or click to browse</span>}
            <span className="text-xs text-gray-500">{exts.join(", ")} · max {maxMb} MB</span>
          </label>
        </div>
        {tool.fields.map((f) => (
          <div key={f.name}>
            <label htmlFor={f.name} className="mb-1.5 block text-sm text-gray-300">{f.label}</label>
            {f.type === "select"
              ? <select id={f.name} className="input" value={vals[f.name]} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })}>{f.options!.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
              : <input id={f.name} className="input" type="number" min={f.min} max={f.max} step="any" value={vals[f.name]} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />}
          </div>
        ))}
        <button className="btn btn-primary w-full" disabled={busy || !file}>{busy ? <><Loader2 size={16} className="animate-spin" />Working…</> : tool.output === "info" ? "Inspect file" : "Start processing"}</button>
        {err && <p role="alert" className="flex items-start gap-2 text-sm text-red-300"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{err}</p>}
      </form>

      <section className="card p-5 lg:col-span-3" aria-live="polite">
        <h2 className="mb-4 text-sm font-semibold text-gray-300">Result</h2>
        {!job && !busy && <p className="py-10 text-center text-sm text-gray-500">Your output will appear here once processing finishes.</p>}
        {busy && !job && <p className="flex items-center gap-2 py-10 text-sm text-gray-400"><Loader2 size={16} className="animate-spin" />Uploading and validating…</p>}
        {job && (job.status === "queued" || job.status === "processing") && (
          <div className="space-y-3 py-6">
            <div className="flex justify-between text-sm"><span>{job.status === "queued" ? "Waiting in queue…" : "Processing…"}</span><span>{job.progress}%</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-indigo-400 transition-all" style={{ width: `${Math.max(job.progress, 3)}%` }} /></div>
            <button type="button" className="btn btn-ghost" onClick={cancel}><X size={15} />Cancel</button>
          </div>
        )}
        {job?.status === "failed" && <p role="alert" className="flex items-start gap-2 text-sm text-red-300"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{job.error}</p>}
        {job?.status === "cancelled" && <p className="text-sm text-gray-400">Job cancelled.</p>}
        {job?.status === "done" && (
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} />Finished successfully</p>
            {job.result && <dl className="divide-y divide-white/10 text-sm">{job.result.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-gray-400">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>}
            {job.outputName && (<>
              {["mp4", "webm"].includes(ext) && <video controls className="max-h-80 w-full rounded-xl bg-black" src={src} />}
              {["mp3", "m4a", "ogg", "opus", "wav", "flac"].includes(ext) && <audio controls className="w-full" src={src} />}
              {["jpg", "png"].includes(ext) && /* eslint-disable-next-line @next/next/no-img-element */ <img alt="Extracted frame" className="max-h-80 rounded-xl" src={src} />}
              <p className="text-sm text-gray-400">{job.outputName} · {job.outputSize ? fmtBytes(job.outputSize) : ""}{file && job.outputSize && tool.group === "Video" && ext !== "jpg" && ext !== "png" ? ` (original ${fmtBytes(file.size)})` : ""}</p>
              <a className="btn btn-primary" href={`/api/jobs/${job.id}/download`}><Download size={16} />Download</a>
              <p className="text-xs text-gray-500">Files are removed from the server automatically after the retention period.</p>
            </>)}
          </div>
        )}
      </section>
    </div>
  );
}
