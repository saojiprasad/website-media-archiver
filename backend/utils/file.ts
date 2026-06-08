import crypto from "crypto";
import path from "path";
import fs from "fs-extra";
import { MediaType } from "../types";

export const MEDIA_EXTENSIONS: Record<MediaType, string[]> = {
  video: ["mp4", "webm", "mov", "m4v", "avi", "mkv", "mpeg", "mpg", "ogv"],
  image: ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "tif", "tiff", "avif", "ico"],
  audio: ["mp3", "wav", "ogg", "m4a", "aac", "flac", "opus", "weba"],
  document: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv", "txt", "rtf", "zip"]
};

export function mediaTypeFromExtension(extension: string): MediaType | null {
  const clean = extension.replace(/^\./, "").toLowerCase();
  for (const [type, extensions] of Object.entries(MEDIA_EXTENSIONS) as [MediaType, string[]][]) {
    if (extensions.includes(clean)) {
      return type;
    }
  }
  return null;
}

export function extensionFromUrl(urlValue: string): string {
  try {
    const url = new URL(urlValue);
    const ext = path.extname(url.pathname).replace(".", "").toLowerCase();
    return ext.replace(/[^a-z0-9]/g, "");
  } catch {
    return "";
  }
}

export function filenameFromUrl(urlValue: string, mediaType: MediaType): string {
  let candidate = "";
  try {
    const url = new URL(urlValue);
    candidate = decodeURIComponent(path.basename(url.pathname));
  } catch {
    candidate = "";
  }

  const extension = extensionFromUrl(urlValue);
  if (!candidate || candidate === "/" || candidate === "." || candidate.length > 180) {
    const digest = crypto.createHash("sha1").update(urlValue).digest("hex").slice(0, 14);
    candidate = extension ? `${mediaType}-${digest}.${extension}` : `${mediaType}-${digest}`;
  }

  const sanitized = sanitizeFilename(candidate);
  if (path.extname(sanitized) || !extension) {
    return sanitized;
  }
  return `${sanitized}.${extension}`;
}

export function sanitizeFilename(filename: string): string {
  const cleaned = filename
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 180);

  return cleaned || "media-file";
}

export function folderNameForType(type: MediaType): string {
  switch (type) {
    case "video":
      return "Videos";
    case "image":
      return "Images";
    case "audio":
      return "Audio";
    case "document":
      return "Documents";
  }
}

export function jobFolderName(jobId: number): string {
  return `Job_${String(jobId).padStart(3, "0")}`;
}

export async function ensureUniquePath(targetPath: string): Promise<string> {
  const parsed = path.parse(targetPath);
  let candidate = targetPath;
  let index = 1;

  while (await fs.pathExists(candidate)) {
    candidate = path.join(parsed.dir, `${parsed.name} (${index})${parsed.ext}`);
    index += 1;
  }

  return candidate;
}

export async function hashFile(filePath: string): Promise<string> {
  const hash = crypto.createHash("sha256");
  const stream = fs.createReadStream(filePath);

  return new Promise((resolve, reject) => {
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}
