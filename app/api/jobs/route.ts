import { randomUUID } from "crypto";
import { rm, writeFile } from "fs/promises";
import path from "path";
import { cfg, dirs } from "@/lib/config";
import { db } from "@/lib/db";
import { enqueue, ensureInit, outPath, queueFull, toDTO } from "@/lib/jobs";
import { plan, probe, summarize, UserError, validateParams } from "@/lib/media";
import { extsFor, TOOLS } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(e: unknown) {
  if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Unexpected server error." }, { status: 500 });
}

export async function GET(req: Request) {
  try {
    await ensureInit();
    const limit = Math.min(Number(new URL(req.url).searchParams.get("limit")) || 20, 100);
    const jobs = await db.job.findMany({ orderBy: { createdAt: "desc" }, take: limit });
    return Response.json(jobs.map(toDTO));
  } catch (e) { return fail(e); }
}

export async function POST(req: Request) {
  let inp = "";
  try {
    await ensureInit();
    if (queueFull()) throw new UserError("Too many jobs are waiting. Try again shortly.", 429);
    const fd = await req.formData();
    const tool = TOOLS.find((t) => t.id === fd.get("tool"));
    if (!tool) throw new UserError("Unknown tool.");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a non-empty file first.");
    if (file.size > cfg.maxUploadMb * 1048576) throw new UserError(`File is larger than the ${cfg.maxUploadMb} MB limit.`, 413);
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (!extsFor(tool).includes(ext)) throw new UserError(`".${ext}" is not supported here. Use: ${extsFor(tool).join(", ")}.`);
    let raw: unknown = {};
    try { raw = JSON.parse(String(fd.get("params") || "{}")); } catch { throw new UserError("Invalid parameters."); }
    const p = validateParams(tool, raw);

    const id = randomUUID();
    inp = path.join(dirs.up, `${id}.${ext}`);
    await writeFile(inp, Buffer.from(await file.arrayBuffer()));
    const meta = await probe(inp);
    const needs = tool.input === "video" ? "video" : "audio";
    if (!meta.streams.some((s) => s.codec_type === needs)) throw new UserError(`This file has no ${needs} stream.`);

    const name = file.name.replace(/[\u0000-\u001f]/g, "").slice(0, 120);
    const stem = file.name.replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "_").slice(0, 60) || "file";
    if (tool.output === "info") {
      await rm(inp, { force: true });
      await db.job.create({ data: { id, originalName: name, tool: tool.id, status: "done", progress: 100, result: JSON.stringify(summarize(meta)), finishedAt: new Date() } });
      return Response.json({ id });
    }
    const out = plan(tool, p, inp, path.join(dirs.out, id), meta);
    await db.job.create({ data: { id, originalName: name, tool: tool.id, outputName: `${stem}-${tool.suffix}.${out.ext}`, outputExt: out.ext } });
    enqueue(id, { kind: "ffmpeg", args: out.args, inp, outPath: outPath(id, out.ext), dur: out.dur });
    return Response.json({ id });
  } catch (e) {
    if (inp) await rm(inp, { force: true });
    return fail(e);
  }
}
