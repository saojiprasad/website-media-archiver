import { RuntimeConfig, LoggerSet } from "./types";
import { ArchiveDatabase } from "./database/ArchiveDatabase";
import { EventBus } from "./services/EventBus";
import { SettingsService } from "./services/SettingsService";
import { StorageService } from "./services/StorageService";
import { ReportService } from "./services/ReportService";
import { Crawler } from "./crawler/Crawler";
import { DownloadManager } from "./downloader/DownloadManager";

export interface AppContext {
  config: RuntimeConfig;
  db: ArchiveDatabase;
  events: EventBus;
  settings: SettingsService;
  storage: StorageService;
  reports: ReportService;
  crawler: Crawler;
  downloads: DownloadManager;
  loggers: LoggerSet;
}
