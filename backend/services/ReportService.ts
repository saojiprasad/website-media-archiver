import path from "path";
import fs from "fs-extra";
import { ArchiveDatabase } from "../database/ArchiveDatabase";
import { StorageService } from "./StorageService";
import { JobRow, JobSummary, MediaRow, PageRow } from "../types";
import { nowIso } from "../utils/time";
import { jobFolderName } from "../utils/file";
import { AppError } from "../utils/errors";

export interface ExportResult {
  path: string;
  filename: string;
  summary: JobSummary;
}

export class ReportService {
  constructor(
    private readonly db: ArchiveDatabase,
    private readonly storage: StorageService,
    private readonly dataDir: string
  ) {}

  async summary(jobId: number): Promise<JobSummary> {
    const job = this.db.getJob(jobId);
    if (!job) {
      throw new AppError("Job was not found", 404);
    }
    const storageUsed = await this.storage.jobStorage(job);
    const summary = this.db.getJobSummary(jobId, storageUsed);
    if (!summary) {
      throw new AppError("Job summary was not found", 404);
    }
    return summary;
  }

  async export(jobId: number, format: "csv" | "json"): Promise<ExportResult> {
    const job = this.db.getJob(jobId);
    if (!job) {
      throw new AppError("Job was not found", 404);
    }

    const summary = await this.summary(jobId);
    const pages = this.db.getPagesForJob(jobId);
    const media = this.db.getMediaForJob(jobId);
    const reportsDir = path.join(this.dataDir, "reports");
    await fs.ensureDir(reportsDir);

    const timestamp = nowIso().replace(/[:.]/g, "-");
    const filename = `${jobFolderName(job.id)}-${timestamp}.${format}`;
    const filePath = path.join(reportsDir, filename);

    if (format === "json") {
      await fs.writeJson(
        filePath,
        {
          generatedAt: nowIso(),
          summary,
          pages,
          media
        },
        { spaces: 2 }
      );
    } else {
      await fs.writeFile(filePath, this.buildCsv(job, summary, pages, media), "utf8");
    }

    return {
      path: filePath,
      filename,
      summary
    };
  }

  private buildCsv(job: JobRow, summary: JobSummary, pages: PageRow[], media: MediaRow[]): string {
    const rows: string[][] = [
      ["Report Type", "Website Media Archiver"],
      ["Generated At", nowIso()],
      ["Job ID", String(job.id)],
      ["Website URL", job.website_url],
      ["Status", job.status],
      ["Total Pages", String(summary.totalPages)],
      ["Total Media", String(summary.totalMedia)],
      ["Downloaded Files", String(summary.downloadedFiles)],
      ["Failed Files", String(summary.failedFiles)],
      ["Storage Used Bytes", String(summary.storageUsed)],
      [],
      ["Pages"],
      ["Page ID", "URL", "Title", "Status Code", "Depth", "Scanned At"],
      ...pages.map((page) => [
        String(page.id),
        page.url,
        page.title,
        String(page.status_code),
        String(page.depth),
        page.scanned_at
      ]),
      [],
      ["Media"],
      [
        "Media ID",
        "Filename",
        "Type",
        "Extension",
        "Source URL",
        "Media URL",
        "Size",
        "Status",
        "Download Path",
        "Hash",
        "Discovery Date",
        "Error"
      ],
      ...media.map((item) => [
        String(item.id),
        item.filename,
        item.type,
        item.extension,
        item.source_url,
        item.media_url,
        String(item.size),
        item.status,
        item.download_path,
        item.hash,
        item.created_at,
        item.error_message || ""
      ])
    ];

    return rows.map((row) => row.map(csvCell).join(",")).join("\n");
  }
}

function csvCell(value: string): string {
  if (value.includes(",") || value.includes("\"") || value.includes("\n")) {
    return `"${value.replace(/"/g, "\"\"")}"`;
  }
  return value;
}
