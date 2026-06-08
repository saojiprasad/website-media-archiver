import path from "path";
import axios, { AxiosError } from "axios";
import fs from "fs-extra";
import { pipeline } from "stream/promises";
import { ArchiveDatabase } from "../database/ArchiveDatabase";
import { DuplicateService } from "./DuplicateService";
import { EventBus } from "../services/EventBus";
import { SettingsService } from "../services/SettingsService";
import { StorageService } from "../services/StorageService";
import { JobRow, LoggerSet, MediaRow } from "../types";
import { ensureUniquePath, hashFile } from "../utils/file";
import { errorMessage, isDiskSpaceError, isPermissionError } from "../utils/errors";
import { nowIso, secondsBetween } from "../utils/time";

interface RunningDownload {
  controller: AbortController;
  paused: boolean;
}

export class DownloadManager {
  private readonly duplicateService: DuplicateService;
  private readonly queue: number[] = [];
  private readonly running = new Map<number, RunningDownload>();
  private processing = false;

  constructor(
    private readonly db: ArchiveDatabase,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
    private readonly events: EventBus,
    private readonly loggers: LoggerSet
  ) {
    this.duplicateService = new DuplicateService(db);
  }

  enqueue(mediaIds: number[]): MediaRow[] {
    return this.enqueueInternal(mediaIds, true);
  }

  enqueueAllVideos(): { queuedCount: number } {
    const ids = this.db.listDownloadableMediaIdsByType("video");
    const queued = this.enqueueInternal(ids, false);
    if (queued.length > 0) {
      this.events.publish("download", { queuedCount: queued.length, type: "video" });
      this.events.publish("dashboard", {});
    }
    return { queuedCount: queued.length };
  }

  private enqueueInternal(mediaIds: number[], publishItems: boolean): MediaRow[] {
    const uniqueIds = Array.from(new Set(mediaIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)));
    const rows = this.db.getMediaByIds(uniqueIds);
    const queued: number[] = [];

    for (const row of rows) {
      if (["completed", "already_exists", "running", "queued"].includes(row.status)) {
        continue;
      }
      if (!this.queue.includes(row.id) && !this.running.has(row.id)) {
        queued.push(row.id);
        this.queue.push(row.id);
      }
    }

    const updated = this.db.updateMediaStatusForIds(queued, "queued");
    if (publishItems) {
      for (const item of updated) {
        this.events.publish("download", item);
      }
    }

    void this.processQueue();
    return updated;
  }

  list(): MediaRow[] {
    return this.db.listDownloads();
  }

  pause(mediaId: number): MediaRow | null {
    const queuedIndex = this.queue.indexOf(mediaId);
    if (queuedIndex >= 0) {
      this.queue.splice(queuedIndex, 1);
      const media = this.db.updateMedia(mediaId, { status: "paused", speed_bps: 0, eta_seconds: null });
      this.events.publish("download", media);
      return media;
    }

    const active = this.running.get(mediaId);
    if (active) {
      active.paused = true;
      active.controller.abort();
      const media = this.db.updateMedia(mediaId, { status: "paused", speed_bps: 0, eta_seconds: null });
      this.events.publish("download", media);
      return media;
    }

    return this.db.getMedia(mediaId);
  }

  resume(mediaId: number): MediaRow[] {
    return this.enqueue([mediaId]);
  }

  private async processQueue(): Promise<void> {
    if (this.processing) {
      return;
    }

    this.processing = true;
    try {
      while (this.queue.length > 0) {
        const { concurrentDownloads } = this.settings.getSettings();
        if (this.running.size >= concurrentDownloads) {
          await new Promise((resolve) => setTimeout(resolve, 200));
          continue;
        }

        const mediaId = this.queue.shift()!;
        if (this.running.has(mediaId)) {
          continue;
        }

        const controller = new AbortController();
        this.running.set(mediaId, { controller, paused: false });
        void this.downloadWithRetries(mediaId, controller).finally(() => {
          this.running.delete(mediaId);
          void this.processQueue();
        });
      }
    } finally {
      this.processing = false;
    }
  }

  private async downloadWithRetries(mediaId: number, controller: AbortController): Promise<void> {
    const settings = this.settings.getSettings();
    const attempts = settings.retryAttempts + 1;
    let lastError = "";

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const active = this.running.get(mediaId);
      if (!active || active.paused) {
        return;
      }

      try {
        await this.downloadOnce(mediaId, controller);
        return;
      } catch (error) {
        const activeAfterError = this.running.get(mediaId);
        if (activeAfterError?.paused || controller.signal.aborted) {
          this.db.updateMedia(mediaId, { status: "paused", speed_bps: 0, eta_seconds: null });
          return;
        }

        lastError = readableDownloadError(error);
        this.loggers.download.warn("Download attempt failed", { mediaId, attempt, error: lastError });
      }
    }

    const failed = this.db.updateMedia(mediaId, {
      status: "failed",
      error_message: lastError || "Download failed",
      speed_bps: 0,
      eta_seconds: null
    });
    this.events.publish("download", failed);
    this.events.publish("dashboard", {});
  }

  private async downloadOnce(mediaId: number, controller: AbortController): Promise<void> {
    const media = this.db.getMedia(mediaId);
    if (!media) {
      return;
    }

    const job = this.db.getJob(media.job_id);
    if (!job) {
      throw new Error("Parent job was not found");
    }

    await this.storage.ensureJobFolders(job);
    const targetDirectory = this.storage.getTypeFolder(job, media.type);
    await fs.ensureDir(targetDirectory);

    const initialPath = path.join(targetDirectory, media.filename);
    const duplicateBefore = await this.duplicateService.checkBeforeDownload(media, initialPath);
    if (duplicateBefore.duplicate && duplicateBefore.source) {
      const updated = this.db.updateMedia(media.id, {
        status: "already_exists",
        download_path: duplicateBefore.source.download_path,
        hash: duplicateBefore.hash || duplicateBefore.source.hash,
        size: duplicateBefore.source.size,
        progress: 100,
        downloaded_bytes: duplicateBefore.source.size,
        speed_bps: 0,
        eta_seconds: 0,
        error_message: null
      });
      this.loggers.download.info("Download skipped because media already exists", {
        mediaId: media.id,
        reason: duplicateBefore.reason,
        existingId: duplicateBefore.source.id
      });
      this.events.publish("download", updated);
      this.events.publish("dashboard", {});
      return;
    }

    const finalPath = (await fs.pathExists(initialPath)) ? await ensureUniquePath(initialPath) : initialPath;
    const tempPath = `${finalPath}.part`;
    await fs.remove(tempPath).catch(() => undefined);

    const running = this.db.updateMedia(media.id, {
      status: "running",
      download_path: finalPath,
      progress: 0,
      downloaded_bytes: 0,
      speed_bps: 0,
      eta_seconds: null,
      error_message: null
    });
    this.events.publish("download", running);

    const settings = this.settings.getSettings();
    const startedAt = Date.now();
    let lastProgressAt = 0;
    let downloaded = 0;
    let totalSize = media.size || 0;

    this.loggers.download.info("Download started", { mediaId: media.id, url: media.media_url });

    const response = await axios.get(media.media_url, {
      responseType: "stream",
      timeout: settings.timeoutMs,
      signal: controller.signal,
      headers: {
        "User-Agent": settings.browserUserAgent
      },
      validateStatus: (status) => status >= 200 && status < 400
    });

    const contentLength = Number(response.headers["content-length"] || 0);
    if (Number.isFinite(contentLength) && contentLength > 0) {
      totalSize = contentLength;
      this.db.updateMedia(media.id, { size: totalSize });
    }

    response.data.on("data", (chunk: Buffer) => {
      downloaded += chunk.length;
      const elapsedSeconds = Math.max(secondsBetween(startedAt, Date.now()), 0.1);
      const speed = Math.round(downloaded / elapsedSeconds);
      const progress = totalSize > 0 ? Math.min(99.9, (downloaded / totalSize) * 100) : 0;
      const eta = totalSize > 0 && speed > 0 ? Math.max(0, Math.round((totalSize - downloaded) / speed)) : null;

      const now = Date.now();
      if (now - lastProgressAt > 500) {
        lastProgressAt = now;
        const updated = this.db.updateMedia(media.id, {
          downloaded_bytes: downloaded,
          speed_bps: speed,
          progress,
          eta_seconds: eta
        });
        this.events.publish("download", updated);
      }
    });

    try {
      await pipeline(response.data, fs.createWriteStream(tempPath));
    } catch (error) {
      await fs.remove(tempPath).catch(() => undefined);
      throw error;
    }

    const duplicateAfter = await this.duplicateService.checkAfterDownload(media, tempPath);
    if (duplicateAfter.duplicate && duplicateAfter.source) {
      await fs.remove(tempPath).catch(() => undefined);
      const updated = this.db.updateMedia(media.id, {
        status: "already_exists",
        download_path: duplicateAfter.source.download_path,
        hash: duplicateAfter.hash || duplicateAfter.source.hash,
        size: duplicateAfter.source.size || totalSize || downloaded,
        progress: 100,
        downloaded_bytes: duplicateAfter.source.size || totalSize || downloaded,
        speed_bps: 0,
        eta_seconds: 0,
        error_message: null
      });
      this.loggers.download.info("Download skipped after hash duplicate detection", {
        mediaId: media.id,
        existingId: duplicateAfter.source.id
      });
      this.events.publish("download", updated);
      this.events.publish("dashboard", {});
      return;
    }

    await fs.move(tempPath, finalPath, { overwrite: false });
    const hash = duplicateAfter.hash || (await hashFile(finalPath));
    const finalSize = totalSize || downloaded;
    const completed = this.db.updateMedia(media.id, {
      status: "completed",
      download_path: finalPath,
      hash,
      size: finalSize,
      progress: 100,
      downloaded_bytes: finalSize,
      speed_bps: 0,
      eta_seconds: 0,
      error_message: null,
      updated_at: nowIso()
    });
    this.loggers.download.info("Download completed", { mediaId: media.id, path: finalPath });
    this.events.publish("download", completed);
    this.events.publish("dashboard", {});
  }
}

function readableDownloadError(error: unknown): string {
  if (isDiskSpaceError(error)) {
    return "Disk is full while writing the download";
  }
  if (isPermissionError(error)) {
    return "Permission denied while writing the download";
  }
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError;
    if (axiosError.response?.status) {
      return `HTTP ${axiosError.response.status} while downloading media`;
    }
    if (axiosError.code === "ECONNABORTED") {
      return "Download timed out";
    }
    if (axiosError.code === "ERR_CANCELED") {
      return "Download was paused";
    }
  }
  return errorMessage(error);
}
