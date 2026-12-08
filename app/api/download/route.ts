import { randomUUID } from "crypto";
import { db } from "@/lib/db";
import { enqueue, ensureInit, queueFull } from "@/lib/jobs";
import { UserError } from "@/lib/media";
import { canonicalUrl, pickAdapter } from "@/lib/sources";
import { validateUrl } from "@/lib/sources/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const BR = ["96", "128", "192", "256", "320"];

function validate(b: Record<string, unknown>) {
  const p: Record<string, string> = {};
  const mode = b.mode as "video" | "audio" | "thumbnail";
  if (mode !== "video" && mode !== "audio" && mode !== "thumbnail") throw new UserError("Choose video, audio or thumbnail.");
  if (mode === "video") {
    const h = String(b.height ?? "best"), c = String(b.container ?? "mp4");
    if (h !== "best" && !(/^\d{3,4}$/.test(h) && +h >= 100 && +h <= 4320)) throw new UserError("Invalid resolution.");
    if (c !== "mp4" && c !== "mkv") throw new UserError("Invalid container.");
    p.height = h; p.container = c;
  }
  if (mode === "audio") {
    const f = String(b.format ?? "mp3"), br = String(b.bitrate ?? "192"), src = String(b.source ?? "best");
    if (!["mp3", "m4a", "opus", "original"].includes(f)) throw new UserError("Invalid audio format.");
    if (!BR.includes(br)) throw new UserError("Invalid bitrate.");
    if (src !== "best" && !/^[\w][\w.-]{0,39}$/.test(src)) throw new UserError("Invalid audio source.");
    p.format = f; p.bitrate = br; p.source = src;
  }
  return { mode, p };
}

export async function POST(req: Request) {
  try {
    await ensureInit();
    if (queueFull()) throw new UserError("Too many jobs are waiting. Try again shortly.", 429);
    const b = await req.json().catch(() => ({}));
    const u = await validateUrl(b.url);
    const ad = pickAdapter(u);
    const url = canonicalUrl(ad, u);
    const { mode, p } = validate(b);
    const title = String(b.title || "download").normalize("NFKC").replace(/[^\p{L}\p{N} _\-().,'&]+/gu, "_").trim().slice(0, 80) || "download";
    const site = ad.id === "generic" ? String(b.site || u.hostname).slice(0, 40) : ad.site;
    const id = randomUUID();
    await db.job.create({ data: { id, originalName: title, tool: `download-${mode}`, site, stage: "queued", sourceUrl: u.origin + u.pathname } });
    enqueue(id, { kind: "download", url, mode, p, adapter: ad.id, title });
    return Response.json({ id });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Unexpected server error." }, { status: 500 });
  }
}
