import { Pause, Play, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { IconButton } from "../components/IconButton";
import { ProgressBar } from "../components/ProgressBar";
import { StatusBadge } from "../components/StatusBadge";
import { api } from "../services/api";
import { MediaRow } from "../types";
import { formatBytes, formatDuration } from "../utils/format";

export function Downloads({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const [downloads, setDownloads] = useState<MediaRow[]>([]);
  const [message, setMessage] = useState("");

  async function load() {
    setDownloads(await api.downloads());
  }

  useEffect(() => {
    load().catch((error) => setMessage(error instanceof Error ? error.message : "Unable to load downloads"));
  }, [refreshKey]);

  async function pause(id: number) {
    await api.pauseDownload(id);
    await load();
    onChanged();
  }

  async function resume(id: number) {
    await api.resumeDownload(id);
    await load();
    onChanged();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-normal">Downloads</h1>
        <IconButton icon={RefreshCw} label="Refresh downloads" variant="secondary" onClick={() => load()}>
          Refresh
        </IconButton>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Media</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Downloaded</th>
                <th className="px-4 py-3">Remaining</th>
                <th className="px-4 py-3">Speed</th>
                <th className="px-4 py-3">ETA</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {downloads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    No downloads
                  </td>
                </tr>
              ) : (
                downloads.map((item) => {
                  const remaining = Math.max(0, item.size - item.downloaded_bytes);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <td className="max-w-[320px] px-4 py-3">
                        <div className="truncate font-semibold">#{item.id} {item.filename}</div>
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400">{item.media_url}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="w-56 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <ProgressBar value={item.progress} />
                          <span className="w-12 text-right text-xs text-slate-500 dark:text-slate-400">{item.progress.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">{formatBytes(item.downloaded_bytes)}</td>
                      <td className="px-4 py-3">{formatBytes(remaining)}</td>
                      <td className="px-4 py-3">{formatBytes(item.speed_bps)}/s</td>
                      <td className="px-4 py-3">{formatDuration(item.eta_seconds)}</td>
                      <td className="px-4 py-3">
                        {item.status === "running" || item.status === "queued" ? (
                          <IconButton icon={Pause} label="Pause download" variant="secondary" onClick={() => pause(item.id)} className="px-2" />
                        ) : item.status === "paused" || item.status === "failed" ? (
                          <IconButton icon={Play} label="Resume download" variant="primary" onClick={() => resume(item.id)} className="px-2" />
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {message ? <div className="rounded-md bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">{message}</div> : null}
    </div>
  );
}
