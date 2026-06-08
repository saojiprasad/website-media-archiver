import { FolderOpen, Play, Square } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Field, inputClass, textareaClass } from "../components/Field";
import { IconButton } from "../components/IconButton";
import { StatusBadge } from "../components/StatusBadge";
import { api } from "../services/api";
import { JobRow, MediaType } from "../types";
import { formatDate, parseJsonList } from "../utils/format";

const mediaOptions: { value: MediaType; label: string }[] = [
  { value: "video", label: "Videos" },
  { value: "image", label: "Images" },
  { value: "audio", label: "Audio" },
  { value: "document", label: "Documents" }
];

export function Jobs({
  jobs,
  refreshKey,
  onChanged
}: {
  jobs: JobRow[];
  refreshKey: number;
  onChanged: () => void;
}) {
  const [websiteUrl, setWebsiteUrl] = useState("https://example.com");
  const [maxPages, setMaxPages] = useState(500);
  const [maxDepth, setMaxDepth] = useState(5);
  const [onlyEnteredDomain, setOnlyEnteredDomain] = useState(true);
  const [allowedDomains, setAllowedDomains] = useState("");
  const [selectedTypes, setSelectedTypes] = useState<MediaType[]>(["video", "image", "audio", "document"]);
  const [outputFolder, setOutputFolder] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api.settings().then((settings) => setOutputFolder(settings.downloadFolder)).catch(() => undefined);
  }, []);

  const canStart = useMemo(() => websiteUrl.trim().startsWith("http") && selectedTypes.length > 0, [websiteUrl, selectedTypes]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      await api.startJob({
        websiteUrl,
        maxPages,
        maxDepth,
        onlyEnteredDomain,
        allowedDomains: allowedDomains.split(/[\n,]/).map((item) => item.trim()).filter(Boolean),
        mediaTypes: selectedTypes,
        outputFolder
      });
      setMessage("Crawl job started");
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to start job");
    } finally {
      setSaving(false);
    }
  }

  async function chooseFolder() {
    const folder = await window.desktop?.selectFolder?.();
    if (folder) {
      setOutputFolder(folder);
    }
  }

  async function cancelJob(id: number) {
    await api.cancelJob(id);
    onChanged();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
      <section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h1 className="text-lg font-semibold">New Crawl Job</h1>
        </div>
        <form onSubmit={submit} className="space-y-4 p-4">
          <Field label="Website URL">
            <input className={inputClass} value={websiteUrl} onChange={(event) => setWebsiteUrl(event.target.value)} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Maximum Pages">
              <input
                className={inputClass}
                type="number"
                min={1}
                max={100000}
                value={maxPages}
                onChange={(event) => setMaxPages(Number(event.target.value))}
              />
            </Field>
            <Field label="Maximum Depth">
              <input
                className={inputClass}
                type="number"
                min={0}
                max={100}
                value={maxDepth}
                onChange={(event) => setMaxDepth(Number(event.target.value))}
              />
            </Field>
          </div>

          <label className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
            <input
              type="checkbox"
              checked={onlyEnteredDomain}
              onChange={(event) => setOnlyEnteredDomain(event.target.checked)}
              className="h-4 w-4 accent-teal-600"
            />
            <span>Only crawl entered domain</span>
          </label>

          <Field label="Allowed Domains">
            <textarea
              className={textareaClass}
              value={allowedDomains}
              disabled={onlyEnteredDomain}
              onChange={(event) => setAllowedDomains(event.target.value)}
            />
          </Field>

          <div>
            <div className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Media Types</div>
            <div className="grid grid-cols-2 gap-2">
              {mediaOptions.map((option) => (
                <label
                  key={option.value}
                  className="flex h-10 items-center gap-3 rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={selectedTypes.includes(option.value)}
                    onChange={(event) => {
                      setSelectedTypes((current) =>
                        event.target.checked
                          ? Array.from(new Set([...current, option.value]))
                          : current.filter((type) => type !== option.value)
                      );
                    }}
                    className="h-4 w-4 accent-teal-600"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </div>

          <Field label="Output Folder">
            <div className="flex gap-2">
              <input className={inputClass} value={outputFolder} onChange={(event) => setOutputFolder(event.target.value)} />
              <IconButton type="button" icon={FolderOpen} label="Choose output folder" variant="secondary" onClick={chooseFolder} className="shrink-0 px-2" />
            </div>
          </Field>

          <IconButton type="submit" icon={Play} label="Start crawl" variant="primary" disabled={!canStart || saving} className="w-full">
            Start
          </IconButton>

          {message ? <div className="rounded-md bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">{message}</div> : null}
        </form>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-lg font-semibold">Jobs</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Website</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Pages</th>
                <th className="px-4 py-3">Media</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    No jobs
                  </td>
                </tr>
              ) : (
                jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="px-4 py-3 font-semibold">#{job.id}</td>
                    <td className="max-w-[360px] truncate px-4 py-3">{job.website_url}</td>
                    <td className="max-w-[220px] truncate px-4 py-3 text-slate-500 dark:text-slate-400">
                      {parseJsonList(job.allowed_domains).join(", ")}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="px-4 py-3">{job.pages_scanned}</td>
                    <td className="px-4 py-3">{job.media_found}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{formatDate(job.created_at)}</td>
                    <td className="px-4 py-3">
                      {job.status === "running" ? (
                        <IconButton icon={Square} label="Cancel job" variant="danger" onClick={() => cancelJob(job.id)} className="px-2" />
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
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
