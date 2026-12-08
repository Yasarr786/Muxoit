import { notFound } from "next/navigation";
import { ICONS } from "@/components/icons";
import ToolRunner from "@/components/ToolRunner";
import { cfg } from "@/lib/config";
import { extsFor, TOOLS } from "@/lib/tools";

export const dynamic = "force-dynamic";

export default function ToolPage({ params }: { params: { tool: string } }) {
  const t = TOOLS.find((x) => x.id === params.tool);
  if (!t) notFound();
  const I = ICONS[t.id];
  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-500/15 text-indigo-300"><I size={22} /></span>
        <div><h1 className="text-2xl font-semibold tracking-tight">{t.name}</h1><p className="text-sm text-gray-400">{t.desc}</p></div>
      </header>
      <ToolRunner key={t.id} tool={t} exts={extsFor(t)} maxMb={cfg.maxUploadMb} />
    </div>
  );
}
