import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import { db } from "@/lib/db";
import { outPath } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MIME: Record<string, string> = { mp4: "video/mp4", webm: "video/webm", mkv: "video/x-matroska", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac", jpg: "image/jpeg", png: "image/png" };

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const nf = () => Response.json({ error: "File not found or expired." }, { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(params.id)) return nf();
  const job = await db.job.findUnique({ where: { id: params.id } });
  if (!job || job.status !== "done" || !job.outputExt || job.expired) return nf();
  const file = outPath(job.id, job.outputExt);
  const st = await stat(file).catch(() => null);
  if (!st) return nf();

  const url = new URL(req.url);
  const name = (job.outputName || `output.${job.outputExt}`).replace(/[^\w.\- ]/g, "_");
  const headers: Record<string, string> = { "Content-Type": MIME[job.outputExt] || "application/octet-stream", "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff", "Content-Disposition": `${url.searchParams.get("inline") === "1" ? "inline" : "attachment"}; filename="${name}"` };
  let start = 0, end = st.size - 1, status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (m && (m[1] || m[2])) {
    start = m[1] ? Number(m[1]) : st.size - Number(m[2]);
    end = m[1] && m[2] ? Math.min(Number(m[2]), end) : end;
    if (start > end || start < 0) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${st.size}` } });
    status = 206; headers["Content-Range"] = `bytes ${start}-${end}/${st.size}`;
  }
  headers["Content-Length"] = String(end - start + 1);
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream, { status, headers });
}
