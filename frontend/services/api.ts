import {
  AppSettings,
  DashboardStats,
  JobRow,
  JobSummary,
  MediaListResult,
  MediaRow
} from "../types";

let apiBaseUrlPromise: Promise<string> | null = null;

export function getApiBaseUrl(): Promise<string> {
  if (!apiBaseUrlPromise) {
    apiBaseUrlPromise = window.desktop?.getApiBaseUrl
      ? window.desktop.getApiBaseUrl()
      : Promise.resolve(import.meta.env.VITE_API_URL || "http://127.0.0.1:4317/api");
  }
  return apiBaseUrlPromise;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = await getApiBaseUrl();
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });

  if (!response.ok) {
    let message = `Request failed with ${response.status}`;
    try {
      const body = (await response.json()) as { error?: string };
      message = body.error || message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export const api = {
  dashboard: () => request<DashboardStats>("/dashboard"),
  jobs: () => request<JobRow[]>("/jobs"),
  startJob: (body: unknown) =>
    request<JobRow>("/jobs", {
      method: "POST",
      body: JSON.stringify(body)
    }),
  cancelJob: (id: number) => request<JobRow>(`/jobs/${id}/cancel`, { method: "POST" }),
  media: (query: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      params.set(key, String(value));
    }
    return request<MediaListResult>(`/media?${params.toString()}`);
  },
  downloadMedia: (id: number) => request<{ queued: MediaRow[] }>(`/media/${id}/download`, { method: "POST" }),
  downloadSelected: (ids: number[]) =>
    request<{ queued: MediaRow[] }>("/media/download", {
      method: "POST",
      body: JSON.stringify({ ids })
    }),
  downloadAllVideos: () => request<{ queuedCount: number }>("/media/download-all-videos", { method: "POST" }),
  downloads: () => request<MediaRow[]>("/downloads"),
  pauseDownload: (id: number) => request<MediaRow>(`/downloads/${id}/pause`, { method: "POST" }),
  resumeDownload: (id: number) => request<{ queued: MediaRow[] }>(`/downloads/${id}/resume`, { method: "POST" }),
  settings: () => request<AppSettings>("/settings"),
  saveSettings: (settings: Partial<AppSettings>) =>
    request<AppSettings>("/settings", {
      method: "PUT",
      body: JSON.stringify(settings)
    }),
  reportSummary: (jobId: number) => request<JobSummary>(`/reports/jobs/${jobId}/summary`),
  exportReport: (jobId: number, format: "csv" | "json") =>
    request<{ path: string; filename: string; summary: JobSummary }>(`/reports/jobs/${jobId}/${format}`, { method: "POST" })
};
