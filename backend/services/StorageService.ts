import path from "path";
import fs from "fs-extra";
import { JobRow, MediaType } from "../types";
import { folderNameForType, jobFolderName } from "../utils/file";
import { SettingsService } from "./SettingsService";

export interface StorageSnapshot {
  storageUsed: number;
  totalFiles: number;
  archiveRoot: string;
}

export class StorageService {
  constructor(private readonly settingsService: SettingsService) {}

  getArchiveRoot(baseFolder?: string): string {
    const base = baseFolder && baseFolder.trim() ? baseFolder.trim() : this.settingsService.getSettings().downloadFolder;
    return path.join(base, "Archive");
  }

  getJobRoot(job: Pick<JobRow, "id" | "output_folder">): string {
    return path.join(this.getArchiveRoot(job.output_folder), jobFolderName(job.id));
  }

  getTypeFolder(job: Pick<JobRow, "id" | "output_folder">, type: MediaType): string {
    return path.join(this.getJobRoot(job), folderNameForType(type));
  }

  async ensureJobFolders(job: Pick<JobRow, "id" | "output_folder">): Promise<void> {
    await Promise.all([
      fs.ensureDir(this.getTypeFolder(job, "video")),
      fs.ensureDir(this.getTypeFolder(job, "image")),
      fs.ensureDir(this.getTypeFolder(job, "audio")),
      fs.ensureDir(this.getTypeFolder(job, "document"))
    ]);
  }

  async snapshot(baseFolder?: string): Promise<StorageSnapshot> {
    const archiveRoot = this.getArchiveRoot(baseFolder);
    const stats = await this.measureFolder(archiveRoot);
    return {
      archiveRoot,
      ...stats
    };
  }

  async jobStorage(job: Pick<JobRow, "id" | "output_folder">): Promise<number> {
    return (await this.measureFolder(this.getJobRoot(job))).storageUsed;
  }

  private async measureFolder(folderPath: string): Promise<{ storageUsed: number; totalFiles: number }> {
    if (!(await fs.pathExists(folderPath))) {
      return { storageUsed: 0, totalFiles: 0 };
    }

    const queue = [folderPath];
    let storageUsed = 0;
    let totalFiles = 0;

    while (queue.length > 0) {
      const current = queue.pop()!;
      let entries: string[] = [];
      try {
        entries = await fs.readdir(current);
      } catch {
        continue;
      }

      for (const entry of entries) {
        const entryPath = path.join(current, entry);
        try {
          const stat = await fs.stat(entryPath);
          if (stat.isDirectory()) {
            queue.push(entryPath);
          } else if (stat.isFile()) {
            storageUsed += stat.size;
            totalFiles += 1;
          }
        } catch {
          continue;
        }
      }
    }

    return { storageUsed, totalFiles };
  }
}
