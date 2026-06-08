export type PageKey = "dashboard" | "jobs" | "media" | "downloads" | "reports" | "settings";
export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type MediaType = "video" | "image" | "audio" | "document";
export type MediaStatus = "discovered" | "queued" | "running" | "completed" | "failed" | "paused" | "already_exists";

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

export interface MediaListResult {
  rows: MediaRow[];
  total: number;
}

export interface AppSettings {
  concurrentDownloads: number;
  requestDelayMs: number;
  retryAttempts: number;
  downloadFolder: string;
  browserUserAgent: string;
  timeoutMs: number;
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
