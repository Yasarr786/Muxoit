import { spawn, ChildProcess } from "child_process";
import { copyFile, mkdir, readdir, rm, stat } from "fs/promises";
import path from "path";
import type { Job } from "@prisma/client";
import { cfg, dirs } from "./config";
import { db } from "./db";
import { planDownload, probe, UserError } from "./media";
import { adapterById } from "./sources";
import { downloadArgs, friendlyError } from "./sources/ytdlp";
import type { JobDTO } from "./tools";

type Spec =
  | { kind: "ffmpeg"; args: string[]; inp: string; outPath: string; dur: number }
  | { kind: "download"; url: string; mode: "video" | "audio" | "thumbnail"; p: Record<string, string>; adapter: string; title: string };
type Run = { child?: ChildProcess; cancel?: boolean; timeout?: boolean };
type State = { queue: string[]; running: Map<string, Run>; specs: Map<string, Spec>; ready: boolean; lastClean: number };
type Result = { ok: boolean; err: string; size?: number; ext?: string; name?: string };
const g = globalThis as unknown as { __sk?: State };
const S: State = g.__sk ?? (g.__sk = { queue: [], running: new Map(), specs: new Map(), ready: false, lastClean: 0 });

export const outPath = (id: string, ext: string) => path.join(dirs.out, `${id}.${ext}`);
export const queueFull = () => S.queue.length >= 20;

export function toDTO(j: Job): JobDTO {
  return { id: j.id, name: j.originalName, tool: j.tool, status: j.status as JobDTO["status"], progress: j.progress, outputName: j.expired ? null : j.outputName, outputSize: j.outputSize, site: j.site, stage: j.stage, error: j.error, result: j.result ? JSON.parse(j.result) : null, expired: j.expired, createdAt: j.createdAt.toISOString() };
}

export async function ensureInit() {
  for (const d of [dirs.up, dirs.out, dirs.work]) await mkdir(d, { recursive: true });
  if (!S.ready) {
    S.ready = true;
    await db.job.updateMany({ where: { status: { in: ["queued", "processing"] } }, data: { status: "failed", error: "Interrupted by a server restart.", finishedAt: new Date() } });
  }
  if (Date.now() - S.lastClean > 60000) { S.lastClean = Date.now(); await cleanup().catch(() => {}); }
}

export async function cleanup() {
  const cutoff = new Date(Date.now() - cfg.retentionMs);
  const old = await db.job.findMany({ where: { expired: false, outputExt: { not: null }, finishedAt: { lt: cutoff } } });
  for (const j of old) {
    await rm(outPath(j.id, j.outputExt!), { force: true });
    await db.job.update({ where: { id: j.id }, data: { expired: true } });
  }
  for (const dir of [dirs.up, dirs.work]) {
    for (const f of await readdir(dir).catch(() => [] as string[])) {
      const id = f.split(".")[0];
      if (S.specs.has(id) || S.running.has(id)) continue;
      const st = await stat(path.join(dir, f)).catch(() => null);
      if (st && Date.now() - st.mtimeMs > cfg.retentionMs) await rm(path.join(dir, f), { recursive: true, force: true });
    }
  }
}

export function enqueue(id: string, spec: Spec) {
  S.specs.set(id, spec);
  S.queue.push(id);
  pump();
}

function pump() {
  while (S.running.size < cfg.concurrency && S.queue.length) {
    const id = S.queue.shift()!;
    S.running.set(id, {});
    execute(id).catch(() => {}).finally(() => { S.running.delete(id); S.specs.delete(id); pump(); });
  }
}

function proc(st: Run, cmd: string, args: string[], onOut?: (line: string) => void) {
  return new Promise<{ ok: boolean; err: string }>((resolve) => {
    let err = "", buf = "";
    const child = spawn(cmd, args, { windowsHide: true });
    st.child = child;
    child.stdout.on("data", (d) => { buf += d; const ls = buf.split(/\r?\n/); buf = ls.pop()!; ls.forEach((l) => onOut?.(l)); });
    child.stderr.on("data", (d) => { err = (err + d).slice(-3000); });
    child.on("error", (e: NodeJS.ErrnoException) => resolve({ ok: false, err: e.code === "ENOENT" ? `ERROR: ${path.basename(cmd)} is not installed or not on PATH.` : "ERROR: Could not start a processing tool." }));
    child.on("close", (code) => resolve({ ok: code === 0, err }));
  });
}

const progressSetter = (id: string) => {
  let last = -1;
  return (pct: number) => { pct = Math.min(99, Math.max(0, Math.floor(pct))); if (pct >= last + 2) { last = pct; db.job.update({ where: { id }, data: { progress: pct } }).catch(() => {}); } };
};
const ffErr = (e: string) => (e.trim().split("\n").filter(Boolean).pop() || "").split(cfg.storage).join("[storage]").slice(0, 200) || "FFmpeg failed to process this file.";
const ffProgress = (set: (n: number) => void, dur: number, from = 0, span = 100) => (l: string) => {
  const m = /^out_time_(?:us|ms)=(\d+)/.exec(l);
  if (m && dur > 0) set(from + (Number(m[1]) / 1e6 / dur) * span);
};

async function runFfmpegJob(id: string, spec: Extract<Spec, { kind: "ffmpeg" }>, st: Run): Promise<Result> {
  const r = await proc(st, cfg.ffmpeg, spec.args, ffProgress(progressSetter(id), spec.dur));
  await rm(spec.inp, { force: true });
  const size = r.ok ? (await stat(spec.outPath).catch(() => null))?.size : undefined;
  return { ok: !!(r.ok && size), err: r.ok ? "No output was produced. Check the input values (e.g. timestamp)." : ffErr(r.err), size };
}

async function runDownloadJob(id: string, spec: Extract<Spec, { kind: "download" }>, st: Run): Promise<Result> {
  const work = path.join(dirs.work, id), outBase = path.join(dirs.out, id), set = progressSetter(id);
  await mkdir(work, { recursive: true });
  try {
    // Stage 1: retrieve the raw media from the source (yt-dlp)
    let lastOut = "";
    const r1 = await proc(st, cfg.ytdlp, downloadArgs(spec.url, spec.mode, spec.p, work), (l) => {
      const m = /^PROG (\S+) (\S+) (\S+)/.exec(l);
      if (!m) { lastOut = l; return; }
      const total = Number(m[2]) || Number(m[3]), done = Number(m[1]);
      if (total > 0 && done >= 0) set((done / total) * (spec.mode === "thumbnail" ? 90 : 80));
    });
    if (st.cancel || st.timeout) return { ok: false, err: "" };
    if (!r1.ok) return { ok: false, err: friendlyError(r1.err, adapterById(spec.adapter)) };
    const files = (await readdir(work)).filter((f) => f.startsWith("raw.") && !/\.(part|ytdl)$/.test(f));
    if (!files.length) return { ok: false, err: /max-filesize/.test(lastOut) ? `The file is larger than the ${cfg.maxDownloadMb} MB limit.` : "The source did not return a media file." };
    const raw = path.join(work, files[0]);
    const rawSize = (await stat(raw)).size;
    if (!rawSize) return { ok: false, err: "The source returned an empty file." };
    if (rawSize > cfg.maxDownloadMb * 1048576) return { ok: false, err: `The file is larger than the ${cfg.maxDownloadMb} MB limit.` };

    if (spec.mode === "thumbnail") {
      await copyFile(raw, `${outBase}.jpg`);
      return { ok: true, err: "", size: (await stat(`${outBase}.jpg`)).size, ext: "jpg", name: `${spec.title} - thumbnail.jpg` };
    }
    // Stage 2: convert / remux with FFmpeg
    await db.job.update({ where: { id }, data: { stage: "converting", progress: 80 } });
    const plan = planDownload(spec.mode, spec.p, raw, outBase, await probe(raw));
    const r2 = await proc(st, cfg.ffmpeg, plan.args, ffProgress(set, plan.dur, 80, 19));
    if (st.cancel || st.timeout) return { ok: false, err: "" };
    const out = `${outBase}.${plan.ext}`;
    const size = r2.ok ? (await stat(out).catch(() => null))?.size : undefined;
    if (!size) return { ok: false, err: r2.ok ? "Conversion produced no output." : ffErr(r2.err) };
    return { ok: true, err: "", size, ext: plan.ext, name: `${spec.title}.${plan.ext}` };
  } catch (e) {
    return { ok: false, err: e instanceof UserError ? e.message : "Unexpected processing error." };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function execute(id: string) {
  const spec = S.specs.get(id)!, st = S.running.get(id)!;
  await db.job.update({ where: { id }, data: { status: "processing", stage: spec.kind === "download" ? "downloading" : "converting" } });
  const timer = setTimeout(() => { st.timeout = true; st.child?.kill("SIGKILL"); }, cfg.timeoutMs);
  let r: Result;
  try { r = spec.kind === "ffmpeg" ? await runFfmpegJob(id, spec, st) : await runDownloadJob(id, spec, st); } catch { r = { ok: false, err: "Unexpected processing error." }; }
  clearTimeout(timer);
  const fin = new Date();
  const job = await db.job.findUnique({ where: { id } });
  const ext = r.ext ?? job?.outputExt ?? "";
  if (st.cancel) { if (ext) await rm(outPath(id, ext), { force: true }); await db.job.update({ where: { id }, data: { status: "cancelled", stage: null, finishedAt: fin } }); }
  else if (r.ok && r.size) await db.job.update({ where: { id }, data: { status: "done", stage: null, progress: 100, outputSize: r.size, outputExt: ext, ...(r.name ? { outputName: r.name } : {}), finishedAt: fin } });
  else {
    if (ext) await rm(outPath(id, ext), { force: true });
    await db.job.update({ where: { id }, data: { status: "failed", stage: null, error: st.timeout ? `Processing exceeded the ${cfg.timeoutMs / 1000}s time limit.` : r.err || "Processing failed.", finishedAt: fin } });
  }
}

export async function cancelJob(id: string) {
  const qi = S.queue.indexOf(id);
  if (qi >= 0) {
    S.queue.splice(qi, 1);
    const sp = S.specs.get(id); S.specs.delete(id);
    if (sp?.kind === "ffmpeg") await rm(sp.inp, { force: true });
    await db.job.update({ where: { id }, data: { status: "cancelled", stage: null, finishedAt: new Date() } });
    return true;
  }
  const r = S.running.get(id);
  if (r) { r.cancel = true; r.child?.kill("SIGKILL"); return true; }
  return false;
}
