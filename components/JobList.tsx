"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2, XCircle, Ban, Clock } from "lucide-react";
import { JobDTO, TOOLS } from "@/lib/tools";
import { fmtBytes } from "@/lib/format";

const LABELS: Record<string, string> = { "download-video": "Video download", "download-audio": "Audio download", "download-thumbnail": "Thumbnail" };
const BADGE: Record<JobDTO["status"], { c: string; i: React.ReactNode }> = {
  queued: { c: "text-amber-300", i: <Clock size={14} /> },
  processing: { c: "text-sky-300", i: <Loader2 size={14} className="animate-spin" /> },
  done: { c: "text-emerald-300", i: <CheckCircle2 size={14} /> },
  failed: { c: "text-red-300", i: <XCircle size={14} /> },
  cancelled: { c: "text-gray-400", i: <Ban size={14} /> },
};

export default function JobList({ limit = 20 }: { limit?: number }) {
  const [jobs, setJobs] = useState<JobDTO[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try { const r = await fetch(`/api/jobs?limit=${limit}`, { cache: "no-store" }); if (!r.ok) throw 0; const d = await r.json(); if (alive) { setJobs(d); setErr(false); } } catch { if (alive) setErr(true); }
    };
    load(); const t = setInterval(load, 3000);
    return () => { alive = false; clearInterval(t); };
  }, [limit]);

  if (err && !jobs) return <p className="card p-6 text-sm text-red-300">Could not load job history. Is the database initialized? Run <code>npm run setup</code>.</p>;
  if (!jobs) return <div className="card flex items-center gap-2 p-6 text-sm text-gray-400"><Loader2 size={16} className="animate-spin" />Loading…</div>;
  if (!jobs.length) return <div className="card p-8 text-center text-sm text-gray-400">No jobs yet. Pick a tool and process a file — it will show up here.</div>;
  return (
    <ul className="card divide-y divide-white/10">
      {jobs.map((j) => {
        const b = BADGE[j.status];
        return (
          <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" title={j.name}>{j.name}</p>
              <p className="text-xs text-gray-500">{TOOLS.find((t) => t.id === j.tool)?.name ?? LABELS[j.tool] ?? j.tool}{j.site ? ` · ${j.site}` : ""} · {new Date(j.createdAt).toLocaleString()}</p>
              {j.error && <p className="mt-1 text-xs text-red-300">{j.error}</p>}
            </div>
            <div className="flex items-center gap-3">
              <span className={`flex items-center gap-1.5 text-xs ${b.c}`}>{b.i}{j.status}{j.status === "processing" ? ` ${j.stage ?? ""} ${j.progress}%` : ""}</span>
              {j.status === "done" && j.outputName && <a className="btn btn-ghost !px-3 !py-1.5 text-xs" href={`/api/jobs/${j.id}/download`}><Download size={14} />{j.outputSize ? fmtBytes(j.outputSize) : "Download"}</a>}
              {j.status === "done" && j.expired && <span className="text-xs text-gray-500">expired</span>}
              {j.status === "done" && j.result && <span className="text-xs text-gray-500">inspected</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
