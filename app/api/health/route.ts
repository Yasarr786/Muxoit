import { ffmpegStatus } from "@/lib/media";
import { ytdlpVersion } from "@/lib/sources/ytdlp";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() { return Response.json({ ...(await ffmpegStatus()), ytdlp: await ytdlpVersion() }); }
