import { AppSettings } from "../types";
import { ArchiveDatabase } from "../database/ArchiveDatabase";
import { createDefaultSettings } from "../config";

export class SettingsService {
  constructor(
    private readonly db: ArchiveDatabase,
    private readonly dataDir: string
  ) {
    this.db.seedSettings(createDefaultSettings(dataDir));
  }

  getSettings(): AppSettings {
    return {
      ...createDefaultSettings(this.dataDir),
      ...this.db.getSettings()
    };
  }

  updateSettings(input: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const next: AppSettings = {
      ...current,
      ...input,
      concurrentDownloads: sanitizeNumber(input.concurrentDownloads, current.concurrentDownloads, 1, 25),
      requestDelayMs: sanitizeNumber(input.requestDelayMs, current.requestDelayMs, 0, 60000),
      retryAttempts: sanitizeNumber(input.retryAttempts, current.retryAttempts, 0, 10),
      timeoutMs: sanitizeNumber(input.timeoutMs, current.timeoutMs, 1000, 180000),
      downloadFolder: typeof input.downloadFolder === "string" && input.downloadFolder.trim() ? input.downloadFolder.trim() : current.downloadFolder,
      browserUserAgent:
        typeof input.browserUserAgent === "string" && input.browserUserAgent.trim()
          ? input.browserUserAgent.trim()
          : current.browserUserAgent
    };

    this.db.updateSettings(next);
    return next;
  }
}

function sanitizeNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(parsed)));
}
