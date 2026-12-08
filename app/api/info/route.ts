import { UserError } from "@/lib/media";
import { canonicalUrl, pickAdapter, summarizeInfo } from "@/lib/sources";
import { validateUrl } from "@/lib/sources/validate";
import { getInfo } from "@/lib/sources/ytdlp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let active = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const u = await validateUrl(body.url);
    const ad = pickAdapter(u);
    const url = canonicalUrl(ad, u);
    if (active >= 3) throw new UserError("Too many lookups at once. Try again in a moment.", 429);
    active++;
    try { return Response.json(summarizeInfo(await getInfo(url, ad), ad, url)); } finally { active--; }
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Unexpected server error." }, { status: 500 });
  }
}
