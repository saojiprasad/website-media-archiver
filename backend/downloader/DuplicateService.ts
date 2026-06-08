import fs from "fs-extra";
import { ArchiveDatabase } from "../database/ArchiveDatabase";
import { MediaRow } from "../types";
import { hashFile } from "../utils/file";

export interface DuplicateResult {
  duplicate: boolean;
  source?: MediaRow;
  hash?: string;
  reason?: "url" | "filename" | "hash";
}

export class DuplicateService {
  constructor(private readonly db: ArchiveDatabase) {}

  async checkBeforeDownload(media: MediaRow, destinationPath: string): Promise<DuplicateResult> {
    const byUrl = this.db.findCompletedByUrl(media.media_url, media.id);
    if (byUrl && (await fs.pathExists(byUrl.download_path))) {
      return { duplicate: true, source: byUrl, hash: byUrl.hash, reason: "url" };
    }

    if (await fs.pathExists(destinationPath)) {
      const existingHash = await hashFile(destinationPath);
      const byHash = this.db.findCompletedByHash(existingHash, media.id);
      if (byHash && (await fs.pathExists(byHash.download_path))) {
        return { duplicate: true, source: byHash, hash: existingHash, reason: "filename" };
      }
      return { duplicate: false, hash: existingHash };
    }

    return { duplicate: false };
  }

  async checkAfterDownload(media: MediaRow, tempPath: string): Promise<DuplicateResult> {
    const hash = await hashFile(tempPath);
    const byHash = this.db.findCompletedByHash(hash, media.id);
    if (byHash && (await fs.pathExists(byHash.download_path))) {
      return { duplicate: true, source: byHash, hash, reason: "hash" };
    }
    return { duplicate: false, hash };
  }
}
