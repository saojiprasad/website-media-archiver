import * as cheerio from "cheerio";
import { AnalyzedMedia, MediaType, PageAnalysis } from "../types";
import { extensionFromUrl, filenameFromUrl, mediaTypeFromExtension } from "../utils/file";
import { normalizeUrl } from "../utils/url";

const META_MEDIA_SELECTORS = [
  "meta[property='og:image']",
  "meta[property='og:video']",
  "meta[property='og:audio']",
  "meta[name='twitter:image']",
  "meta[name='twitter:player:stream']"
];

export class PageAnalyzer {
  analyze(html: string, pageUrl: string, selectedTypes: MediaType[]): PageAnalysis {
    const $ = cheerio.load(html);
    const selected = new Set(selectedTypes);
    const links = this.extractLinks($, pageUrl);
    const media = new Map<string, AnalyzedMedia>();

    const addCandidate = (raw: string | undefined, fallbackType?: MediaType) => {
      if (!raw) {
        return;
      }
      for (const part of this.splitCandidate(raw)) {
        const mediaUrl = normalizeUrl(part, pageUrl);
        if (!mediaUrl || media.has(mediaUrl)) {
          continue;
        }
        const extension = extensionFromUrl(mediaUrl);
        const detectedType = fallbackType || mediaTypeFromExtension(extension);
        if (!detectedType || !selected.has(detectedType)) {
          continue;
        }
        media.set(mediaUrl, {
          mediaUrl,
          sourceUrl: pageUrl,
          filename: filenameFromUrl(mediaUrl, detectedType),
          extension,
          type: detectedType
        });
      }
    };

    $("img[src]").each((_, element) => addCandidate($(element).attr("src"), "image"));
    $("img[srcset], source[srcset]").each((_, element) => addCandidate($(element).attr("srcset")));
    $("picture source[src]").each((_, element) => addCandidate($(element).attr("src"), "image"));

    $("video[src]").each((_, element) => addCandidate($(element).attr("src"), "video"));
    $("video source[src]").each((_, element) => addCandidate($(element).attr("src"), "video"));
    $("track[src]").each((_, element) => addCandidate($(element).attr("src"), "document"));

    $("audio[src]").each((_, element) => addCandidate($(element).attr("src"), "audio"));
    $("audio source[src]").each((_, element) => addCandidate($(element).attr("src"), "audio"));

    $("a[href], iframe[src], embed[src], object[data], link[href]").each((_, element) => {
      addCandidate($(element).attr("href") || $(element).attr("src") || $(element).attr("data"));
    });

    for (const selector of META_MEDIA_SELECTORS) {
      $(selector).each((_, element) => addCandidate($(element).attr("content")));
    }

    return {
      links,
      media: Array.from(media.values())
    };
  }

  extractTitle(html: string): string {
    const $ = cheerio.load(html);
    const title = $("title").first().text().replace(/\s+/g, " ").trim();
    return title.slice(0, 500);
  }

  private extractLinks($: cheerio.CheerioAPI, pageUrl: string): string[] {
    const links = new Set<string>();
    $("a[href], area[href]").each((_, element) => {
      const normalized = normalizeUrl($(element).attr("href") || "", pageUrl);
      if (normalized) {
        links.add(normalized);
      }
    });
    return Array.from(links);
  }

  private splitCandidate(raw: string): string[] {
    if (!raw.includes(",")) {
      return [raw.trim()];
    }

    return raw
      .split(",")
      .map((entry) => entry.trim().split(/\s+/)[0])
      .filter(Boolean);
  }
}
