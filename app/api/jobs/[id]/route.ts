import { db } from "@/lib/db";
import { cancelJob, toDTO } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/;

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const job = UUID.test(params.id) ? await db.job.findUnique({ where: { id: params.id } }) : null;
  return job ? Response.json(toDTO(job)) : Response.json({ error: "Job not found." }, { status: 404 });
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return Response.json({ error: "Job not found." }, { status: 404 });
  const ok = await cancelJob(params.id);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "Job is not running." }, { status: 409 });
}
