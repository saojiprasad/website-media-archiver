import path from "path";
import fs from "fs-extra";
import DatabaseConstructor = require("better-sqlite3");
import {
  AppSettings,
  DashboardStats,
  JobRow,
  JobStatus,
  JobSummary,
  MediaRow,
  MediaStatus,
  MediaType,
  PageRow,
  StartJobInput
} from "../types";
import { nowIso } from "../utils/time";

type SqlParam = string | number | null;

export interface MediaListFilters {
  search?: string;
  type?: string;
  status?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export class ArchiveDatabase {
  private db: DatabaseConstructor.Database;

  constructor(private readonly dataDir: string) {
    const dbDir = path.join(dataDir, "database");
    fs.ensureDirSync(dbDir);
    this.db = new DatabaseConstructor(path.join(dbDir, "archive.db"));
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("synchronous = NORMAL");
    this.db.pragma("foreign_keys = ON");
    this.migrate();
  }

  close(): void {
    this.db.close();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        website_url TEXT NOT NULL,
        status TEXT NOT NULL,
        pages_scanned INTEGER NOT NULL DEFAULT 0,
        media_found INTEGER NOT NULL DEFAULT 0,
        started_at TEXT,
        completed_at TEXT,
        max_pages INTEGER NOT NULL,
        max_depth INTEGER NOT NULL,
        allowed_domains TEXT NOT NULL,
        only_entered_domain INTEGER NOT NULL DEFAULT 1,
        media_types TEXT NOT NULL,
        output_folder TEXT NOT NULL,
        error_message TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id INTEGER NOT NULL,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        status_code INTEGER NOT NULL,
        depth INTEGER NOT NULL,
        scanned_at TEXT NOT NULL,
        FOREIGN KEY(job_id) REFERENCES jobs(id) ON DELETE CASCADE,
        UNIQUE(job_id, url)
      );

      CREATE TABLE IF NOT EXISTS media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id INTEGER NOT NULL,
        page_id INTEGER NOT NULL,
        media_url TEXT NOT NULL,
        source_url TEXT NOT NULL,
        filename TEXT NOT NULL,
        extension TEXT NOT NULL,
        type TEXT NOT NULL,
        size INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        download_path TEXT NOT NULL DEFAULT '',
        hash TEXT NOT NULL DEFAULT '',
        error_message TEXT,
        progress REAL NOT NULL DEFAULT 0,
        downloaded_bytes INTEGER NOT NULL DEFAULT 0,
        speed_bps INTEGER NOT NULL DEFAULT 0,
        eta_seconds INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY(job_id) REFERENCES jobs(id) ON DELETE CASCADE,
        FOREIGN KEY(page_id) REFERENCES pages(id) ON DELETE CASCADE,
        UNIQUE(job_id, media_url)
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
      CREATE INDEX IF NOT EXISTS idx_pages_job_depth ON pages(job_id, depth);
      CREATE INDEX IF NOT EXISTS idx_pages_url ON pages(url);
      CREATE INDEX IF NOT EXISTS idx_media_job ON media(job_id);
      CREATE INDEX IF NOT EXISTS idx_media_type ON media(type);
      CREATE INDEX IF NOT EXISTS idx_media_status ON media(status);
      CREATE INDEX IF NOT EXISTS idx_media_extension ON media(extension);
      CREATE INDEX IF NOT EXISTS idx_media_filename ON media(filename);
      CREATE INDEX IF NOT EXISTS idx_media_hash ON media(hash);
      CREATE INDEX IF NOT EXISTS idx_media_url ON media(media_url);
    `);
  }

  seedSettings(settings: AppSettings): void {
    const insert = this.db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
    const transaction = this.db.transaction((entries: [string, unknown][]) => {
      for (const [key, value] of entries) {
        insert.run(key, JSON.stringify(value));
      }
    });
    transaction(Object.entries(settings));
  }

  getSettings(): Partial<AppSettings> {
    const rows = this.db.prepare("SELECT key, value FROM settings").all() as { key: keyof AppSettings; value: string }[];
    return rows.reduce<Partial<AppSettings>>((acc, row) => {
      try {
        acc[row.key] = JSON.parse(row.value) as never;
      } catch {
        acc[row.key] = row.value as never;
      }
      return acc;
    }, {});
  }

  updateSettings(settings: Partial<AppSettings>): void {
    const statement = this.db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
    const transaction = this.db.transaction((entries: [string, unknown][]) => {
      for (const [key, value] of entries) {
        statement.run(key, JSON.stringify(value));
      }
    });
    transaction(Object.entries(settings));
  }

  createJob(input: StartJobInput): JobRow {
    const createdAt = nowIso();
    const result = this.db
      .prepare(
        `INSERT INTO jobs (
          website_url, status, max_pages, max_depth, allowed_domains,
          only_entered_domain, media_types, output_folder, created_at
        ) VALUES (?, 'queued', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.websiteUrl,
        input.maxPages,
        input.maxDepth,
        JSON.stringify(input.allowedDomains),
        input.onlyEnteredDomain ? 1 : 0,
        JSON.stringify(input.mediaTypes),
        input.outputFolder,
        createdAt
      );

    return this.getJob(Number(result.lastInsertRowid))!;
  }

  getJob(id: number): JobRow | null {
    return (this.db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as JobRow | undefined) || null;
  }

  listJobs(limit = 200): JobRow[] {
    return this.db.prepare("SELECT * FROM jobs ORDER BY id DESC LIMIT ?").all(limit) as JobRow[];
  }

  updateJob(id: number, fields: Partial<Record<keyof JobRow, SqlParam>>): JobRow | null {
    const allowed = new Set([
      "status",
      "pages_scanned",
      "media_found",
      "started_at",
      "completed_at",
      "error_message"
    ]);
    const entries = Object.entries(fields).filter(([key]) => allowed.has(key));
    if (entries.length === 0) {
      return this.getJob(id);
    }

    const assignments = entries.map(([key]) => `${key} = ?`).join(", ");
    const values = entries.map(([, value]) => value);
    this.db.prepare(`UPDATE jobs SET ${assignments} WHERE id = ?`).run(...values, id);
    return this.getJob(id);
  }

  insertPage(page: Omit<PageRow, "id">): PageRow {
    const result = this.db
      .prepare(
        `INSERT OR IGNORE INTO pages (job_id, url, title, status_code, depth, scanned_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(page.job_id, page.url, page.title, page.status_code, page.depth, page.scanned_at);

    if (result.changes > 0) {
      return this.getPage(Number(result.lastInsertRowid))!;
    }

    return this.db.prepare("SELECT * FROM pages WHERE job_id = ? AND url = ?").get(page.job_id, page.url) as PageRow;
  }

  getPage(id: number): PageRow | null {
    return (this.db.prepare("SELECT * FROM pages WHERE id = ?").get(id) as PageRow | undefined) || null;
  }

  incrementPagesScanned(jobId: number): JobRow | null {
    this.db.prepare("UPDATE jobs SET pages_scanned = pages_scanned + 1 WHERE id = ?").run(jobId);
    return this.getJob(jobId);
  }

  insertMedia(media: Omit<MediaRow, "id" | "size" | "status" | "download_path" | "hash" | "error_message" | "progress" | "downloaded_bytes" | "speed_bps" | "eta_seconds" | "created_at" | "updated_at">): MediaRow | null {
    const createdAt = nowIso();
    const result = this.db
      .prepare(
        `INSERT OR IGNORE INTO media (
          job_id, page_id, media_url, source_url, filename, extension, type,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'discovered', ?, ?)`
      )
      .run(
        media.job_id,
        media.page_id,
        media.media_url,
        media.source_url,
        media.filename,
        media.extension,
        media.type,
        createdAt,
        createdAt
      );

    if (result.changes === 0) {
      return null;
    }

    this.db.prepare("UPDATE jobs SET media_found = media_found + 1 WHERE id = ?").run(media.job_id);
    return this.getMedia(Number(result.lastInsertRowid));
  }

  getMedia(id: number): MediaRow | null {
    return (this.db.prepare("SELECT * FROM media WHERE id = ?").get(id) as MediaRow | undefined) || null;
  }

  updateMedia(id: number, fields: Partial<Record<keyof MediaRow, SqlParam>>): MediaRow | null {
    const allowed = new Set([
      "size",
      "status",
      "download_path",
      "hash",
      "error_message",
      "progress",
      "downloaded_bytes",
      "speed_bps",
      "eta_seconds",
      "updated_at"
    ]);
    const withUpdated = { ...fields, updated_at: fields.updated_at || nowIso() };
    const entries = Object.entries(withUpdated).filter(([key]) => allowed.has(key));
    if (entries.length === 0) {
      return this.getMedia(id);
    }

    const assignments = entries.map(([key]) => `${key} = ?`).join(", ");
    const values = entries.map(([, value]) => value);
    this.db.prepare(`UPDATE media SET ${assignments} WHERE id = ?`).run(...values, id);
    return this.getMedia(id);
  }

  listMedia(filters: MediaListFilters = {}): { rows: MediaRow[]; total: number } {
    const page = Math.max(1, Number(filters.page || 1));
    const pageSize = Math.min(500, Math.max(10, Number(filters.pageSize || 100)));
    const where: string[] = [];
    const params: SqlParam[] = [];

    if (filters.search) {
      where.push("(filename LIKE ? OR extension LIKE ? OR media_url LIKE ? OR source_url LIKE ? OR type LIKE ?)");
      const term = `%${filters.search}%`;
      params.push(term, term, term, term, term);
    }
    if (filters.type && filters.type !== "all") {
      where.push("type = ?");
      params.push(filters.type);
    }
    if (filters.status && filters.status !== "all") {
      where.push("status = ?");
      params.push(filters.status);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const sortMap: Record<string, string> = {
      name: "filename",
      size: "size",
      date: "created_at",
      status: "status",
      type: "type"
    };
    const sort = sortMap[filters.sort || "date"] || "created_at";
    const order = filters.order === "asc" ? "ASC" : "DESC";
    const offset = (page - 1) * pageSize;

    const total = (this.db.prepare(`SELECT COUNT(*) AS count FROM media ${whereSql}`).get(...params) as { count: number }).count;
    const rows = this.db
      .prepare(`SELECT * FROM media ${whereSql} ORDER BY ${sort} ${order}, id DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, offset) as MediaRow[];

    return { rows, total };
  }

  listDownloads(): MediaRow[] {
    return this.db
      .prepare(
        `SELECT * FROM media
         WHERE status IN ('queued', 'running', 'paused', 'completed', 'failed', 'already_exists')
         ORDER BY updated_at DESC
         LIMIT 500`
      )
      .all() as MediaRow[];
  }

  getMediaByIds(ids: number[]): MediaRow[] {
    if (ids.length === 0) {
      return [];
    }
    const rows: MediaRow[] = [];
    for (const chunk of chunkIds(ids)) {
      const placeholders = chunk.map(() => "?").join(",");
      rows.push(...(this.db.prepare(`SELECT * FROM media WHERE id IN (${placeholders})`).all(...chunk) as MediaRow[]));
    }
    return rows;
  }

  listDownloadableMediaIdsByType(type: MediaType): number[] {
    const rows = this.db
      .prepare(
        `SELECT id FROM media
         WHERE type = ? AND status IN ('discovered', 'failed', 'paused')
         ORDER BY id ASC`
      )
      .all(type) as { id: number }[];
    return rows.map((row) => row.id);
  }

  findCompletedByUrl(mediaUrl: string, excludeId?: number): MediaRow | null {
    const sql = excludeId
      ? "SELECT * FROM media WHERE media_url = ? AND status IN ('completed', 'already_exists') AND download_path <> '' AND id <> ? ORDER BY id ASC LIMIT 1"
      : "SELECT * FROM media WHERE media_url = ? AND status IN ('completed', 'already_exists') AND download_path <> '' ORDER BY id ASC LIMIT 1";
    const args = excludeId ? [mediaUrl, excludeId] : [mediaUrl];
    return (this.db.prepare(sql).get(...args) as MediaRow | undefined) || null;
  }

  findCompletedByHash(hash: string, excludeId?: number): MediaRow | null {
    if (!hash) {
      return null;
    }
    const sql = excludeId
      ? "SELECT * FROM media WHERE hash = ? AND status = 'completed' AND download_path <> '' AND id <> ? ORDER BY id ASC LIMIT 1"
      : "SELECT * FROM media WHERE hash = ? AND status = 'completed' AND download_path <> '' ORDER BY id ASC LIMIT 1";
    const args = excludeId ? [hash, excludeId] : [hash];
    return (this.db.prepare(sql).get(...args) as MediaRow | undefined) || null;
  }

  getDashboardStats(): Omit<DashboardStats, "storageUsed"> {
    const row = this.db
      .prepare(
        `SELECT
          COUNT(*) AS totalJobs,
          COALESCE(SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END), 0) AS runningJobs,
          COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completedJobs,
          COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failedJobs,
          COALESCE(SUM(pages_scanned), 0) AS pagesScanned,
          COALESCE(SUM(media_found), 0) AS mediaDiscovered
         FROM jobs`
      )
      .get() as Omit<DashboardStats, "mediaDownloaded" | "storageUsed">;

    const downloaded = this.db
      .prepare("SELECT COUNT(*) AS count FROM media WHERE status IN ('completed', 'already_exists')")
      .get() as { count: number };

    return {
      ...row,
      mediaDownloaded: downloaded.count
    };
  }

  getJobSummary(jobId: number, storageUsed: number): JobSummary | null {
    const job = this.getJob(jobId);
    if (!job) {
      return null;
    }

    const mediaCounts = this.db
      .prepare(
        `SELECT
          COUNT(*) AS totalMedia,
          COALESCE(SUM(CASE WHEN status IN ('completed', 'already_exists') THEN 1 ELSE 0 END), 0) AS downloadedFiles,
          COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failedFiles
         FROM media WHERE job_id = ?`
      )
      .get(jobId) as { totalMedia: number; downloadedFiles: number; failedFiles: number };

    const pageCount = this.db.prepare("SELECT COUNT(*) AS count FROM pages WHERE job_id = ?").get(jobId) as { count: number };

    return {
      job,
      totalPages: pageCount.count,
      totalMedia: mediaCounts.totalMedia,
      downloadedFiles: mediaCounts.downloadedFiles,
      failedFiles: mediaCounts.failedFiles,
      storageUsed
    };
  }

  getMediaForJob(jobId: number): MediaRow[] {
    return this.db.prepare("SELECT * FROM media WHERE job_id = ? ORDER BY id ASC").all(jobId) as MediaRow[];
  }

  getPagesForJob(jobId: number): PageRow[] {
    return this.db.prepare("SELECT * FROM pages WHERE job_id = ? ORDER BY id ASC").all(jobId) as PageRow[];
  }

  setInterruptedRunsToFailed(): void {
    const timestamp = nowIso();
    this.db
      .prepare("UPDATE jobs SET status = 'failed', completed_at = ?, error_message = 'Application closed while job was running' WHERE status = 'running'")
      .run(timestamp);
    this.db
      .prepare("UPDATE media SET status = 'failed', updated_at = ?, error_message = 'Application closed while download was running' WHERE status = 'running'")
      .run(timestamp);
  }

  resetQueuedDownloadsToPaused(): void {
    this.db
      .prepare("UPDATE media SET status = 'paused', updated_at = ? WHERE status = 'queued'")
      .run(nowIso());
  }

  countPagesForJob(jobId: number): number {
    return (this.db.prepare("SELECT COUNT(*) AS count FROM pages WHERE job_id = ?").get(jobId) as { count: number }).count;
  }

  countMediaForJob(jobId: number): number {
    return (this.db.prepare("SELECT COUNT(*) AS count FROM media WHERE job_id = ?").get(jobId) as { count: number }).count;
  }

  updateMediaStatusForIds(ids: number[], status: MediaStatus): MediaRow[] {
    if (ids.length === 0) {
      return [];
    }
    for (const chunk of chunkIds(ids)) {
      const placeholders = chunk.map(() => "?").join(",");
      this.db
        .prepare(`UPDATE media SET status = ?, updated_at = ?, error_message = NULL WHERE id IN (${placeholders})`)
        .run(status, nowIso(), ...chunk);
    }
    return this.getMediaByIds(ids);
  }

  markJobStatus(id: number, status: JobStatus, message?: string): JobRow | null {
    const fields: Partial<Record<keyof JobRow, SqlParam>> = { status };
    if (status === "running") {
      fields.started_at = nowIso();
      fields.completed_at = null;
      fields.error_message = null;
    }
    if (["completed", "failed", "cancelled"].includes(status)) {
      fields.completed_at = nowIso();
    }
    if (message) {
      fields.error_message = message;
    }
    return this.updateJob(id, fields);
  }
}

function chunkIds(ids: number[], size = 900): number[][] {
  const chunks: number[][] = [];
  for (let index = 0; index < ids.length; index += size) {
    chunks.push(ids.slice(index, index + size));
  }
  return chunks;
}
