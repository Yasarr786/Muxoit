import JobList from "@/components/JobList";
export default function History() {
  return (<div className="space-y-6"><header><h1 className="text-2xl font-semibold tracking-tight">Processing history</h1><p className="text-sm text-gray-400">Job metadata is kept in SQLite. Output files expire after the retention period.</p></header><JobList limit={50} /></div>);
}
