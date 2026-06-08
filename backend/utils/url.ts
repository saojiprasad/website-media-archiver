export interface UrlScopeOptions {
  rootUrl: string;
  onlyEnteredDomain: boolean;
  allowedDomains: string[];
}

const IGNORED_PROTOCOLS = new Set(["mailto:", "tel:", "javascript:", "data:", "blob:", "sms:"]);

export function toHttpUrl(input: string, base?: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const url = base ? new URL(trimmed, base) : new URL(trimmed);
    if (IGNORED_PROTOCOLS.has(url.protocol)) {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    url.hash = "";
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.slice(0, -1);
    }
    return url;
  } catch {
    return null;
  }
}

export function normalizeUrl(input: string, base?: string): string | null {
  const url = toHttpUrl(input, base);
  if (!url) {
    return null;
  }
  return url.toString();
}

export function hostnameFromUrl(input: string): string {
  const url = toHttpUrl(input);
  return url ? normalizeHost(url.hostname) : "";
}

export function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, "");
}

export function normalizeAllowedDomains(domains: string[]): string[] {
  return Array.from(
    new Set(
      domains
        .map((domain) => domain.trim())
        .filter(Boolean)
        .map((domain) => {
          try {
            return normalizeHost(new URL(domain.includes("://") ? domain : `https://${domain}`).hostname);
          } catch {
            return normalizeHost(domain);
          }
        })
    )
  );
}

export function isAllowedByScope(input: string, options: UrlScopeOptions): boolean {
  const url = toHttpUrl(input);
  const root = toHttpUrl(options.rootUrl);
  if (!url || !root) {
    return false;
  }

  const currentHost = normalizeHost(url.hostname);
  const rootHost = normalizeHost(root.hostname);

  if (options.onlyEnteredDomain) {
    return currentHost === rootHost;
  }

  const allowed = normalizeAllowedDomains(options.allowedDomains);
  if (allowed.length === 0) {
    return currentHost === rootHost;
  }

  return allowed.some((domain) => currentHost === domain || currentHost.endsWith(`.${domain}`));
}

export function sameOriginUrl(input: string, rootUrl: string): boolean {
  const url = toHttpUrl(input);
  const root = toHttpUrl(rootUrl);
  if (!url || !root) {
    return false;
  }
  return url.origin === root.origin;
}
