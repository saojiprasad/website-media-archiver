import { FolderOpen, Save } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Field, inputClass, textareaClass } from "../components/Field";
import { IconButton } from "../components/IconButton";
import { api } from "../services/api";
import { AppSettings } from "../types";

const emptySettings: AppSettings = {
  concurrentDownloads: 5,
  requestDelayMs: 500,
  retryAttempts: 3,
  downloadFolder: "",
  browserUserAgent: "",
  timeoutMs: 30000
};

export function Settings({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const [settings, setSettings] = useState<AppSettings>(emptySettings);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api.settings().then(setSettings).catch((error) => setMessage(error instanceof Error ? error.message : "Unable to load settings"));
  }, [refreshKey]);

  function setField<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function chooseFolder() {
    const folder = await window.desktop?.selectFolder?.();
    if (folder) {
      setField("downloadFolder", folder);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const saved = await api.saveSettings(settings);
    setSettings(saved);
    setMessage("Settings saved");
    onChanged();
  }

  return (
    <div className="max-w-4xl">
      <section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h1 className="text-lg font-semibold">Settings</h1>
        </div>

        <form onSubmit={submit} className="grid gap-4 p-4 md:grid-cols-2">
          <Field label="Concurrent Downloads">
            <input
              className={inputClass}
              type="number"
              min={1}
              max={25}
              value={settings.concurrentDownloads}
              onChange={(event) => setField("concurrentDownloads", Number(event.target.value))}
            />
          </Field>

          <Field label="Request Delay">
            <input
              className={inputClass}
              type="number"
              min={0}
              max={60000}
              value={settings.requestDelayMs}
              onChange={(event) => setField("requestDelayMs", Number(event.target.value))}
            />
          </Field>

          <Field label="Retry Attempts">
            <input
              className={inputClass}
              type="number"
              min={0}
              max={10}
              value={settings.retryAttempts}
              onChange={(event) => setField("retryAttempts", Number(event.target.value))}
            />
          </Field>

          <Field label="Timeout">
            <input
              className={inputClass}
              type="number"
              min={1000}
              max={180000}
              value={settings.timeoutMs}
              onChange={(event) => setField("timeoutMs", Number(event.target.value))}
            />
          </Field>

          <Field label="Download Folder" className="md:col-span-2">
            <div className="flex gap-2">
              <input
                className={inputClass}
                value={settings.downloadFolder}
                onChange={(event) => setField("downloadFolder", event.target.value)}
              />
              <IconButton type="button" icon={FolderOpen} label="Choose download folder" variant="secondary" onClick={chooseFolder} className="shrink-0 px-2" />
            </div>
          </Field>

          <Field label="Browser User Agent" className="md:col-span-2">
            <textarea
              className={textareaClass}
              value={settings.browserUserAgent}
              onChange={(event) => setField("browserUserAgent", event.target.value)}
            />
          </Field>

          <div className="md:col-span-2">
            <IconButton type="submit" icon={Save} label="Save settings" variant="primary">
              Save
            </IconButton>
          </div>

          {message ? <div className="rounded-md bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800 md:col-span-2">{message}</div> : null}
        </form>
      </section>
    </div>
  );
}
