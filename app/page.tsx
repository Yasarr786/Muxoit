import Link from "next/link";
import Downloader from "@/components/Downloader";
import JobList from "@/components/JobList";

export default function Home() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Download video &amp; audio</h1>
        <p className="mt-1 text-sm text-gray-400">Paste a link, pick from the formats that are really available, and save the file. Everything runs on your machine.</p>
      </header>
      <Downloader />
      <section>
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500">Recent activity</h2><Link href="/history" className="text-sm text-indigo-300 hover:underline">View all</Link></div>
        <JobList limit={5} />
      </section>
    </div>
  );
}
