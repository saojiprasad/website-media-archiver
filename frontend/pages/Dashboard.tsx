import { AlertTriangle, CheckCircle2, Database, DownloadCloud, Files, HardDrive, PlayCircle, ScanLine } from "lucide-react";
import { DashboardStats, JobRow } from "../types";
import { formatBytes, formatDate } from "../utils/format";
import { StatCard } from "../components/StatCard";
import { StatusBadge } from "../components/StatusBadge";

const zeroStats: DashboardStats = {
  totalJobs: 0,
  runningJobs: 0,
  completedJobs: 0,
  failedJobs: 0,
  pagesScanned: 0,
  mediaDiscovered: 0,
  mediaDownloaded: 0,
  storageUsed: 0
};

export function Dashboard({ stats, jobs }: { stats: DashboardStats | null; jobs: JobRow[] }) {
  const data = stats || zeroStats;
  const recentJobs = jobs.slice(0, 8);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-normal text-slate-950 dark:text-white">Dashboard</h1>
      </div>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total Crawl Jobs" value={data.totalJobs} icon={Database} tone="slate" />
        <StatCard title="Running Jobs" value={data.runningJobs} icon={PlayCircle} tone="amber" />
        <StatCard title="Completed Jobs" value={data.completedJobs} icon={CheckCircle2} tone="emerald" />
        <StatCard title="Failed Jobs" value={data.failedJobs} icon={AlertTriangle} tone="rose" />
        <StatCard title="Pages Scanned" value={data.pagesScanned} icon={ScanLine} tone="blue" />
        <StatCard title="Media Discovered" value={data.mediaDiscovered} icon={Files} tone="violet" />
        <StatCard title="Media Downloaded" value={data.mediaDownloaded} icon={DownloadCloud} tone="teal" />
        <StatCard title="Storage Used" value={formatBytes(data.storageUsed)} icon={HardDrive} tone="slate" />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-base font-semibold">Recent Jobs</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Job</th>
                <th className="px-4 py-3">Website</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Pages</th>
                <th className="px-4 py-3">Media</th>
                <th className="px-4 py-3">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentJobs.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-slate-500 dark:text-slate-400" colSpan={6}>
                    No crawl jobs yet
                  </td>
                </tr>
              ) : (
                recentJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="px-4 py-3 font-semibold">#{job.id}</td>
                    <td className="max-w-[420px] truncate px-4 py-3">{job.website_url}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="px-4 py-3">{job.pages_scanned}</td>
                    <td className="px-4 py-3">{job.media_found}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(job.started_at || job.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
