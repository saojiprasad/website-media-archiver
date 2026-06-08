import path from "path";
import { AppSettings, RuntimeConfig } from "./types";

export interface ServerOptions {
  port?: number;
  dataDir?: string;
}

function numberFromEnv(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function resolveRuntimeConfig(options: ServerOptions = {}): RuntimeConfig {
  const dataDir = options.dataDir || process.env.WMA_DATA_DIR || process.cwd();
  const port = options.port ?? numberFromEnv(process.env.WMA_PORT, 4317);

  return {
    dataDir: path.resolve(dataDir),
    port
  };
}

export function createDefaultSettings(dataDir: string): AppSettings {
  return {
    concurrentDownloads: 5,
    requestDelayMs: 500,
    retryAttempts: 3,
    downloadFolder: path.join(dataDir, "downloads"),
    browserUserAgent:
      "WebsiteMediaArchiver/1.0 (+local authorized archiving; Electron; Puppeteer)",
    timeoutMs: 30000
  };
}
