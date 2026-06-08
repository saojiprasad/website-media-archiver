import { ArrowDownAZ, ArrowUpAZ, Download, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Field, inputClass } from "../components/Field";
import { IconButton } from "../components/IconButton";
import { StatusBadge } from "../components/StatusBadge";
import { api } from "../services/api";
import { MediaRow } from "../types";
import { formatBytes, formatDate } from "../utils/format";

export function MediaInventory({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const [rows, setRows] = useState<MediaRow[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("date");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState("");

  async function load() {
    const result = await api.media({ search, type, status, sort, order, page: 1, pageSize: 250 });
    setRows(result.rows);
    setTotal(result.total);
  }

  useEffect(() => {
    load().catch((error) => setMessage(error instanceof Error ? error.message : "Unable to load media"));
  }, [search, type, status, sort, order, refreshKey]);

  const allVisibleSelected = useMemo(() => rows.length > 0 && rows.every((row) => selected.has(row.id)), [rows, selected]);

  function toggleVisible(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const row of rows) {
        if (checked) {
          next.add(row.id);
        } else {
          next.delete(row.id);
        }
      }
      return next;
    });
  }

  async function download(ids: number[]) {
    if (ids.length === 0) {
      setMessage("Select media first");
      return;
    }
    const result = await api.downloadSelected(ids);
    setMessage(`${result.queued.length} file${result.queued.length === 1 ? "" : "s"} queued`);
    setSelected(new Set());
    onChanged();
  }

  async function downloadAllVideos() {
    const result = await api.downloadAllVideos();
    setMessage(`${result.queuedCount} video${result.queuedCount === 1 ? "" : "s"} queued`);
    setSelected(new Set());
    onChanged();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Field label="Search" className="min-w-72 flex-1">
          <input className={inputClass} value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
        <Field label="Media Type" className="w-44">
          <select className={inputClass} value={type} onChange={(event) => setType(event.target.value)}>
            <option value="all">All</option>
            <option value="video">Videos</option>
            <option value="image">Images</option>
            <option value="audio">Audio</option>
            <option value="document">Documents</option>
          </select>
        </Field>
        <Field label="Status" className="w-48">
          <select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All</option>
            <option value="discovered">Discovered</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="paused">Paused</option>
            <option value="already_exists">Already Exists</option>
          </select>
        </Field>
        <Field label="Sort" className="w-40">
          <select className={inputClass} value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="name">Name</option>
            <option value="size">Size</option>
            <option value="date">Date</option>
            <option value="status">Status</option>
          </select>
        </Field>
        <IconButton
          icon={order === "asc" ? ArrowUpAZ : ArrowDownAZ}
          label="Toggle sort order"
          variant="secondary"
          onClick={() => setOrder((current) => (current === "asc" ? "desc" : "asc"))}
          className="mb-0 px-2"
        />
        <IconButton icon={RefreshCw} label="Refresh media" variant="secondary" onClick={() => load()} className="px-2" />
        <IconButton icon={Download} label="Download all videos" variant="secondary" onClick={downloadAllVideos}>
          All Videos
        </IconButton>
        <IconButton icon={Download} label="Download selected" variant="primary" onClick={() => download(Array.from(selected))}>
          Selected
        </IconButton>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h1 className="text-lg font-semibold">Media Inventory</h1>
          <div className="text-sm text-slate-500 dark:text-slate-400">{total} item{total === 1 ? "" : "s"}</div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="w-12 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(event) => toggleVisible(event.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </th>
                <th className="px-4 py-3">Media ID</th>
                <th className="px-4 py-3">Filename</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Source URL</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Discovery Date</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    No media found
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(item.id)}
                        onChange={(event) =>
                          setSelected((current) => {
                            const next = new Set(current);
                            if (event.target.checked) {
                              next.add(item.id);
                            } else {
                              next.delete(item.id);
                            }
                            return next;
                          })
                        }
                        className="h-4 w-4 accent-teal-600"
                      />
                    </td>
                    <td className="px-4 py-3 font-semibold">#{item.id}</td>
                    <td className="max-w-[260px] px-4 py-3">
                      <div className="truncate font-medium">{item.filename}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">.{item.extension || "file"}</div>
                    </td>
                    <td className="px-4 py-3 capitalize">{item.type}</td>
                    <td className="max-w-[360px] truncate px-4 py-3 text-slate-600 dark:text-slate-300" title={item.source_url}>
                      {item.source_url}
                    </td>
                    <td className="px-4 py-3">{formatBytes(item.size)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(item.created_at)}</td>
                    <td className="px-4 py-3">
                      <IconButton icon={Download} label="Download media" variant="secondary" onClick={() => download([item.id])} className="px-2" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {message ? <div className="rounded-md bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">{message}</div> : null}
    </div>
  );
}
