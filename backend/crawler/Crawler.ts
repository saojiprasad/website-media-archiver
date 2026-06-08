import puppeteer, { Browser, HTTPResponse, Page } from "puppeteer";
import { ArchiveDatabase } from "../database/ArchiveDatabase";
import { DownloadManager } from "../downloader/DownloadManager";
import { EventBus } from "../services/EventBus";
import { SettingsService } from "../services/SettingsService";
import { StorageService } from "../services/StorageService";
import { AnalyzedMedia, CrawlQueueItem, JobRow, MediaType, StartJobInput, LoggerSet } from "../types";
import { AppError, errorMessage } from "../utils/errors";
import { extensionFromUrl, filenameFromUrl, mediaTypeFromExtension } from "../utils/file";
import { hostnameFromUrl, isAllowedByScope, normalizeAllowedDomains, normalizeUrl } from "../utils/url";
import { nowIso, sleep } from "../utils/time";
import { PageAnalyzer } from "./PageAnalyzer";

interface ActiveCrawl {
  cancelled: boolean;
  browser?: Browser;
}

export class Crawler {
  private readonly analyzer = new PageAnalyzer();
  private readonly active = new Map<number, ActiveCrawl>();

  constructor(
    private readonly db: ArchiveDatabase,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
    private readonly events: EventBus,
    private readonly loggers: LoggerSet,
    private readonly downloads: DownloadManager
  ) {}

  start(input: StartJobInput): JobRow {
    const normalizedUrl = normalizeUrl(input.websiteUrl);
    if (!normalizedUrl) {
      throw new AppError("Enter a valid HTTP or HTTPS website URL", 400);
    }

    const rootHost = hostnameFromUrl(normalizedUrl);
    const selectedTypes = input.mediaTypes.length > 0 ? input.mediaTypes : (["video", "image", "audio", "document"] as MediaType[]);
    const jobInput: StartJobInput = {
      websiteUrl: normalizedUrl,
      maxPages: clampNumber(input.maxPages, 1, 100000, 500),
      maxDepth: clampNumber(input.maxDepth, 0, 100, 5),
      onlyEnteredDomain: Boolean(input.onlyEnteredDomain),
      allowedDomains: input.onlyEnteredDomain ? [rootHost] : normalizeAllowedDomains([rootHost, ...input.allowedDomains]),
      mediaTypes: selectedTypes,
      outputFolder: input.outputFolder || this.settings.getSettings().downloadFolder
    };

    const job = this.db.createJob(jobInput);
    this.active.set(job.id, { cancelled: false });
    this.events.publish("job", job);
    this.events.publish("dashboard", {});
    void this.run(job.id).catch((error) => {
      const failed = this.db.markJobStatus(job.id, "failed", errorMessage(error));
      this.loggers.error.error("Crawl crashed", { jobId: job.id, error: errorMessage(error) });
      this.events.publish("job", failed);
      this.events.publish("notification", { level: "error", message: errorMessage(error) });
      this.events.publish("dashboard", {});
    });
    return job;
  }

  async cancel(jobId: number): Promise<JobRow | null> {
    const active = this.active.get(jobId);
    if (active) {
      active.cancelled = true;
      if (active.browser) {
        await active.browser.close().catch(() => undefined);
      }
    }
    const job = this.db.markJobStatus(jobId, "cancelled", "Crawl cancelled by user");
    this.events.publish("job", job);
    this.events.publish("dashboard", {});
    return job;
  }

  private async run(jobId: number): Promise<void> {
    const job = this.db.getJob(jobId);
    if (!job) {
      throw new AppError("Job was not found", 404);
    }

    const active = this.active.get(jobId);
    if (!active) {
      throw new AppError("Crawl state was not initialized", 500);
    }

    const running = this.db.markJobStatus(jobId, "running");
    this.events.publish("job", running);
    this.events.publish("dashboard", {});
    await this.storage.ensureJobFolders(job);

    const settings = this.settings.getSettings();
    const mediaTypes = parseJsonArray<MediaType>(job.media_types);
    const allowedDomains = parseJsonArray<string>(job.allowed_domains);
    const queue: CrawlQueueItem[] = [{ url: job.website_url, depth: 0 }];
    const queued = new Set<string>([job.website_url]);
    const visited = new Set<string>();

    this.loggers.crawl.info("Crawl started", { jobId, url: job.website_url });

    const browser = await puppeteer.launch({
      headless: true,
      args: ["--disable-dev-shm-usage"]
    });
    active.browser = browser;

    try {
      while (queue.length > 0 && visited.size < job.max_pages) {
        if (active.cancelled) {
          this.loggers.crawl.warn("Crawl cancelled", { jobId });
          return;
        }

        const current = queue.shift()!;
        queued.delete(current.url);
        if (visited.has(current.url)) {
          continue;
        }
        visited.add(current.url);

        const page = await browser.newPage();
        const networkMedia = new Map<string, AnalyzedMedia>();
        const captureMedia = (rawUrl: string, hint?: MediaType) => {
          const candidate = createMediaCandidate(rawUrl, current.url, mediaTypes, hint);
          if (candidate) {
            networkMedia.set(candidate.mediaUrl, candidate);
          }
          return candidate;
        };

        await page.setUserAgent(settings.browserUserAgent);
        page.setDefaultNavigationTimeout(settings.timeoutMs);
        page.setDefaultTimeout(settings.timeoutMs);
        await page.setRequestInterception(true);
        page.on("request", (request) => {
          const type = request.resourceType();
          const mediaCandidate = captureMedia(
            request.url(),
            type === "media" && mediaTypes.includes("video") ? "video" : undefined
          );
          if (mediaCandidate?.type === "video" || mediaCandidate?.type === "audio") {
            void request.abort();
          } else if (["image", "font"].includes(type)) {
            void request.abort();
          } else {
            void request.continue();
          }
        });
        page.on("response", (response) => captureResponseMedia(response, current.url, mediaTypes, networkMedia));

        let statusCode = 0;
        let title = "";
        let html = "";

        try {
          const response = await page.goto(current.url, {
            waitUntil: "domcontentloaded",
            timeout: settings.timeoutMs
          });
          statusCode = response?.status() || 0;
          if (mediaTypes.includes("video")) {
            await this.triggerDynamicVideoDiscovery(page, settings.timeoutMs);
          }
          html = await page.content();
          title = this.analyzer.extractTitle(html);
        } catch (error) {
          title = "";
          this.loggers.crawl.warn("Page scan failed", {
            jobId,
            url: current.url,
            depth: current.depth,
            error: errorMessage(error)
          });
        } finally {
          await page.close().catch(() => undefined);
        }

        const pageRow = this.db.insertPage({
          job_id: jobId,
          url: current.url,
          title,
          status_code: statusCode,
          depth: current.depth,
          scanned_at: nowIso()
        });
        const updatedJob = this.db.incrementPagesScanned(jobId);
        this.events.publish("job", updatedJob);

        if (html && statusCode < 400) {
          const analysis = this.analyzer.analyze(html, current.url, mediaTypes);
          for (const media of analysis.media) {
            networkMedia.set(media.mediaUrl, media);
          }

          if (current.depth < job.max_depth) {
            for (const link of analysis.links) {
              const normalized = normalizeUrl(link);
              if (!normalized || visited.has(normalized) || queued.has(normalized)) {
                continue;
              }
              if (!isAllowedByScope(normalized, {
                rootUrl: job.website_url,
                onlyEnteredDomain: Boolean(job.only_entered_domain),
                allowedDomains
              })) {
                continue;
              }
              const ext = extensionFromUrl(normalized);
              if (ext && mediaTypeFromExtension(ext)) {
                continue;
              }
              queue.push({ url: normalized, depth: current.depth + 1 });
              queued.add(normalized);
            }
          }
        }

        for (const media of networkMedia.values()) {
          const inserted = this.db.insertMedia({
            job_id: jobId,
            page_id: pageRow.id,
            media_url: media.mediaUrl,
            source_url: media.sourceUrl,
            filename: media.filename,
            extension: media.extension,
            type: media.type
          });
          if (inserted) {
            this.events.publish("media", inserted);
            if (inserted.type === "video") {
              this.downloads.enqueue([inserted.id]);
            }
          }
        }

        this.events.publish("dashboard", {});
        if (settings.requestDelayMs > 0) {
          await sleep(settings.requestDelayMs);
        }
      }

      const completed = this.db.markJobStatus(jobId, active.cancelled ? "cancelled" : "completed");
      this.loggers.crawl.info("Crawl finished", { jobId, status: completed?.status });
      this.events.publish("job", completed);
      this.events.publish("dashboard", {});
    } catch (error) {
      const status = active.cancelled ? "cancelled" : "failed";
      const message = active.cancelled ? "Crawl cancelled by user" : errorMessage(error);
      const failed = this.db.markJobStatus(jobId, status, message);
      this.loggers.error.error("Crawl failed", { jobId, error: message });
      this.events.publish("job", failed);
      if (!active.cancelled) {
        this.events.publish("notification", { level: "error", message });
      }
      this.events.publish("dashboard", {});
    } finally {
      this.active.delete(jobId);
      await browser.close().catch(() => undefined);
    }
  }

  private async triggerDynamicVideoDiscovery(page: Page, timeoutMs: number): Promise<void> {
    await page
      .evaluate(() => {
        const videos = Array.from(document.querySelectorAll("video")) as HTMLVideoElement[];
        for (const video of videos.slice(0, 8)) {
          video.muted = true;
          video.preload = "metadata";
          void video.play().catch(() => undefined);
        }
      })
      .catch(() => undefined);

    await sleep(350);

    const maxClicks = 12;
    const waitPerClick = Math.min(900, Math.max(250, Math.round(timeoutMs / 40)));
    for (let index = 0; index < maxClicks; index += 1) {
      const clicked = await page
        .evaluate((candidateIndex) => {
          const words = ["play", "watch", "video", "preview", "episode", "lesson"];
          const elements = Array.from(
            document.querySelectorAll("button, [role='button'], video, [data-video], [data-video-url], [data-mp4], [data-src]")
          ) as HTMLElement[];

          const visible = (element: HTMLElement) => {
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            return rect.width > 8 && rect.height > 8 && style.visibility !== "hidden" && style.display !== "none";
          };

          const candidates = elements.filter((element) => {
            if (!visible(element)) {
              return false;
            }
            const text = [
              element.textContent || "",
              element.getAttribute("aria-label") || "",
              element.getAttribute("title") || "",
              element.getAttribute("class") || "",
              element.id || "",
              element.getAttribute("data-video") || "",
              element.getAttribute("data-video-url") || "",
              element.getAttribute("data-mp4") || "",
              element.getAttribute("data-src") || ""
            ]
              .join(" ")
              .toLowerCase();

            return element.tagName.toLowerCase() === "video" || words.some((word) => text.includes(word));
          });

          const target = candidates[candidateIndex];
          if (!target) {
            return false;
          }

          target.scrollIntoView({ block: "center", inline: "center" });
          target.click();
          return true;
        }, index)
        .catch(() => false);

      if (!clicked) {
        break;
      }
      await sleep(waitPerClick);
    }

    await sleep(1000);
  }
}

function createMediaCandidate(rawUrl: string, pageUrl: string, selectedTypes: MediaType[], hint?: MediaType): AnalyzedMedia | null {
  const mediaUrl = normalizeUrl(rawUrl, pageUrl);
  if (!mediaUrl) {
    return null;
  }

  const extension = extensionFromUrl(mediaUrl);
  const detectedType = mediaTypeFromExtension(extension) || hint || null;
  if (!detectedType || !selectedTypes.includes(detectedType)) {
    return null;
  }

  return {
    mediaUrl,
    sourceUrl: pageUrl,
    filename: filenameFromUrl(mediaUrl, detectedType),
    extension,
    type: detectedType
  };
}

function captureResponseMedia(
  response: HTTPResponse,
  pageUrl: string,
  selectedTypes: MediaType[],
  media: Map<string, AnalyzedMedia>
): void {
  const contentType = String(response.headers()["content-type"] || "").toLowerCase();
  const hint = mediaTypeFromContentType(contentType);
  const candidate = createMediaCandidate(response.url(), pageUrl, selectedTypes, hint);
  if (candidate) {
    media.set(candidate.mediaUrl, candidate);
  }
}

function mediaTypeFromContentType(contentType: string): MediaType | null {
  if (contentType.includes("video/")) {
    return "video";
  }
  if (contentType.includes("audio/")) {
    return "audio";
  }
  if (contentType.includes("image/")) {
    return "image";
  }
  if (
    contentType.includes("application/pdf") ||
    contentType.includes("application/msword") ||
    contentType.includes("application/vnd.") ||
    contentType.includes("text/csv")
  ) {
    return "document";
  }
  return null;
}

function parseJsonArray<T>(value: string): T[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(parsed)));
}
