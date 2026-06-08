import type { Server } from "http";

export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type MediaType = "video" | "image" | "audio" | "document";
export type MediaStatus = "discovered" | "queued" | "running" | "completed" | "failed" | "paused" | "already_exists";

export interface StartJobInput {
  websiteUrl: string;
  maxPages: number;
  maxDepth: number;
  onlyEnteredDomain: boolean;
  allowedDomains: string[];
  mediaTypes: MediaType[];
  outputFolder: string;
}

export interface AppSettings {
  concurrentDownloads: number;
  requestDelayMs: number;
  retryAttempts: number;
  downloadFolder: string;
  browserUserAgent: string;
  timeoutMs: number;
}

export interface RuntimeConfig {
  port: number;
  dataDir: string;
}

export interface ServerStartResult {
  server: Server;
  port: number;
}

export interface CrawlQueueItem {
  url: string;
  depth: number;
}

export interface AnalyzedMedia {
  mediaUrl: string;
  sourceUrl: string;
  filename: string;
  extension: string;
  type: MediaType;
}

export interface PageAnalysis {
  links: string[];
  media: AnalyzedMedia[];
}

export interface JobRow {
  id: number;
  website_url: string;
  status: JobStatus;
  pages_scanned: number;
  media_found: number;
  started_at: string | null;
  completed_at: string | null;
  max_pages: number;
  max_depth: number;
  allowed_domains: string;
  only_entered_domain: number;
  media_types: string;
  output_folder: string;
  error_message: string | null;
  created_at: string;
}

export interface PageRow {
  id: number;
  job_id: number;
  url: string;
  title: string;
  status_code: number;
  depth: number;
  scanned_at: string;
}

export interface MediaRow {
  id: number;
  job_id: number;
  page_id: number;
  media_url: string;
  source_url: string;
  filename: string;
  extension: string;
  type: MediaType;
  size: number;
  status: MediaStatus;
  download_path: string;
  hash: string;
  error_message: string | null;
  progress: number;
  downloaded_bytes: number;
  speed_bps: number;
  eta_seconds: number | null;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  totalJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  pagesScanned: number;
  mediaDiscovered: number;
  mediaDownloaded: number;
  storageUsed: number;
}

export interface JobSummary {
  job: JobRow;
  totalPages: number;
  totalMedia: number;
  downloadedFiles: number;
  failedFiles: number;
  storageUsed: number;
}

export interface ApiEvent {
  type: "dashboard" | "job" | "media" | "download" | "settings" | "notification";
  payload: unknown;
  createdAt: string;
}

export interface LoggerSet {
  crawl: {
    info: (message: string, meta?: Record<string, unknown>) => void;
    warn: (message: string, meta?: Record<string, unknown>) => void;
    error: (message: string, meta?: Record<string, unknown>) => void;
  };
  download: {
    info: (message: string, meta?: Record<string, unknown>) => void;
    warn: (message: string, meta?: Record<string, unknown>) => void;
    error: (message: string, meta?: Record<string, unknown>) => void;
  };
  error: {
    info: (message: string, meta?: Record<string, unknown>) => void;
    warn: (message: string, meta?: Record<string, unknown>) => void;
    error: (message: string, meta?: Record<string, unknown>) => void;
  };
}
