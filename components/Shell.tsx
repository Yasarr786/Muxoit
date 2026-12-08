"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Clapperboard, History, Download, Menu, Search, Settings, X } from "lucide-react";
import { TOOLS } from "@/lib/tools";
import { ICONS } from "./icons";

const PAGES = [
  { href: "/", label: "Downloader", icon: Download },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

function Nav({ onNav }: { onNav: () => void }) {
  const path = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  const items = [
    ...PAGES.map((p) => ({ href: p.href, label: p.label, sub: "Page", text: p.label })),
    ...TOOLS.map((t) => ({ href: `/tools/${t.id}`, label: t.name, sub: `${t.group} tool`, text: `${t.name} ${t.desc}` })),
  ];
  const hits = q.trim() ? items.filter((i) => i.text.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const go = (href: string) => { setQ(""); onNav(); router.push(href); };
  const link = (href: string, label: string, Icon: React.ElementType) => (
    <Link key={href} href={href} onClick={onNav} aria-current={path === href ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${path === href ? "bg-indigo-500/15 text-indigo-200" : "text-gray-400 hover:bg-white/5 hover:text-gray-100"}`}>
      <Icon size={17} />{label}
    </Link>
  );
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4">
      <Link href="/" onClick={onNav} className="flex items-center gap-2.5 px-2 pt-1 text-lg font-semibold tracking-tight">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-emerald-400"><Clapperboard size={17} className="text-white" /></span>muxoit
      </Link>
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-3 text-gray-500" />
        <input aria-label="Search tools" className="input pl-9" placeholder="Search tools…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) go(hits[0].href); if (e.key === "Escape") setQ(""); }} />
        {hits.length > 0 && (
          <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-white/10 bg-[#171a20] shadow-xl">
            {hits.map((h) => (
              <li key={h.href}><button className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-white/10 focus:bg-white/10 focus:outline-none" onClick={() => go(h.href)}>{h.label}<span className="text-xs text-gray-500">{h.sub}</span></button></li>
            ))}
          </ul>
        )}
        {q.trim() && hits.length === 0 && <p className="absolute z-20 mt-1 w-full rounded-xl border border-white/10 bg-[#171a20] px-3 py-2 text-sm text-gray-500">No matches</p>}
      </div>
      <nav className="flex flex-col gap-1" aria-label="Main">
        {PAGES.slice(0, 1).map((p) => link(p.href, p.label, p.icon))}
        {(["Video", "Audio"] as const).map((g) => (
          <div key={g} className="mt-3 flex flex-col gap-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">{g} file tools</p>
            {TOOLS.filter((t) => t.group === g).map((t) => link(`/tools/${t.id}`, t.name, ICONS[t.id]))}
          </div>
        ))}
        <div className="mt-3 flex flex-col gap-1">{PAGES.slice(1).map((p) => link(p.href, p.label, p.icon))}</div>
      </nav>
    </div>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-white/10 bg-black/20 backdrop-blur lg:block"><Nav onNav={() => {}} /></aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#0e1013]/90 px-4 py-3 backdrop-blur lg:hidden">
        <span className="flex items-center gap-2 font-semibold"><Clapperboard size={18} className="text-indigo-400" />muxoit</span>
        <button className="btn btn-ghost !p-2" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={18} /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-[#12151a]">
            <button className="btn btn-ghost absolute right-3 top-3 !p-2" aria-label="Close menu" onClick={() => setOpen(false)}><X size={16} /></button>
            <Nav onNav={() => setOpen(false)} />
          </div>
        </div>
      )}
      <main className="lg:pl-64"><div className="mx-auto max-w-6xl p-4 sm:p-8">{children}</div></main>
    </>
  );
}
