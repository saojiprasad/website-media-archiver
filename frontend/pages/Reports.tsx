import { Download, FileJson, FileSpreadsheet, FolderOpen, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { IconButton } from "../components/IconButton";
import { StatCard } from "../components/StatCard";
import { api } from "../services/api";
import { JobRow, JobSummary } from "../types";
import { formatBytes } from "../utils/format";

export function Reports({ jobs, refreshKey }: { jobs: JobRow[]; refreshKey: number }) {
  const completedOrAnyJobs = useMemo(() => jobs.filter((job) => job.media_found > 0 || job.pages_scanned > 0), [jobs]);
  const [jobId, setJobId] = useState<number>(0);
  const [summary, setSummary] = useState<JobSummary | null>(null);
  const [message, setMessage] = useState("");
  const [lastPath, setLastPath] = useState("");

  useEffect(() => {
    if (!jobId && completedOrAnyJobs.length > 0) {
      setJobId(completedOrAnyJobs[0].id);
    }
  }, [completedOrAnyJobs, jobId]);

  async function loadSummary(id = jobId) {
    if (!id) {
      setSummary(null);
      return;
    }
    setSummary(await api.reportSummary(id));
  }

  useEffect(() => {
    loadSummary().catch(() => setSummary(null));
  }, [jobId, refreshKey]);

  async function exportReport(format: "csv" | "json") {
    if (!jobId) {
      setMessage("Select a job first");
      return;
    }
    const result = await api.exportReport(jobId, format);
    setSummary(result.summary);
    setLastPath(result.path);
    setMessage(`${result.filename} exported`);
  }

  async function reveal() {
    if (lastPath) {
      await window.desktop?.showItemInFolder?.(lastPath);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <label className="block min-w-80 flex-1">
          <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Job</span>
          <select
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            value={jobId}
            onChange={(event) => setJobId(Number(event.target.value))}
          >
            <option value={0}>Select job</option>
            {completedOrAnyJobs.map((job) => (
              <option key={job.id} value={job.id}>
                #{job.id} {job.website_url}
              </option>
            ))}
          </select>
        </label>
        <IconButton icon={RefreshCw} label="Refresh report summary" variant="secondary" onClick={() => loadSummary()} />
        <IconButton icon={FileSpreadsheet} label="Export CSV" variant="primary" onClick={() => exportReport("csv")}>
          CSV
        </IconButton>
        <IconButton icon={FileJson} label="Export JSON" variant="secondary" onClick={() => exportReport("json")}>
          JSON
        </IconButton>
      </div>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatCard title="Total Pages" value={summary?.totalPages || 0} icon={FileSpreadsheet} tone="blue" />
        <StatCard title="Total Media" value={summary?.totalMedia || 0} icon={Download} tone="violet" />
        <StatCard title="Downloaded Files" value={summary?.downloadedFiles || 0} icon={Download} tone="teal" />
        <StatCard title="Failed Files" value={summary?.failedFiles || 0} icon={FileJson} tone="rose" />
        <StatCard title="Storage Used" value={formatBytes(summary?.storageUsed || 0)} icon={FolderOpen} tone="slate" />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-lg font-semibold">Reports</h1>
        <div className="mt-4 flex min-h-10 items-center justify-between gap-3 rounded-md bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">
          <span className="min-w-0 truncate">{message || "No report exported in this session"}</span>
          {lastPath ? (
            <IconButton icon={FolderOpen} label="Show exported report" variant="secondary" onClick={reveal}>
              Show
            </IconButton>
          ) : null}
        </div>
      </section>
    </div>
  );
}
