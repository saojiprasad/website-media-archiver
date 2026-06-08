import http from "http";
import { resolveRuntimeConfig, ServerOptions } from "./config";
import { ArchiveDatabase } from "./database/ArchiveDatabase";
import { createLoggers } from "./logging/logger";
import { EventBus } from "./services/EventBus";
import { SettingsService } from "./services/SettingsService";
import { StorageService } from "./services/StorageService";
import { ReportService } from "./services/ReportService";
import { Crawler } from "./crawler/Crawler";
import { DownloadManager } from "./downloader/DownloadManager";
import { createApp } from "./app";
import { ServerStartResult } from "./types";

export async function startServer(options: ServerOptions = {}): Promise<ServerStartResult> {
  const config = resolveRuntimeConfig(options);
  const db = new ArchiveDatabase(config.dataDir);
  db.setInterruptedRunsToFailed();
  db.resetQueuedDownloadsToPaused();

  const loggers = await createLoggers(config.dataDir);
  const events = new EventBus();
  const settings = new SettingsService(db, config.dataDir);
  const storage = new StorageService(settings);
  const reports = new ReportService(db, storage, config.dataDir);
  const downloads = new DownloadManager(db, settings, storage, events, loggers);
  const crawler = new Crawler(db, settings, storage, events, loggers, downloads);

  const app = createApp({
    config,
    db,
    events,
    settings,
    storage,
    reports,
    crawler,
    downloads,
    loggers
  });

  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(config.port, "127.0.0.1", resolve);
  });

  server.on("close", () => {
    db.close();
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : config.port;
  loggers.crawl.info("Backend server started", { port, dataDir: config.dataDir });

  return { server, port };
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
