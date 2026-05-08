export interface SourceReference {
  title: string;
  url: string;
  snippet?: string;
  via?: string;
}

const URL_REGEX = /(https?:\/\/[^\s<>"')\]]+)/gi;

function trimUrl(raw: string) {
  return raw.replace(/[.,;:!?]+$/, "").trim();
}

function normalizeSource(input: Partial<SourceReference>): SourceReference | null {
  const url = trimUrl(String(input.url || ""));
  if (!url || !url.startsWith("http")) {
    return null;
  }

  const title = String(input.title || "").trim() || url;
  const snippet = input.snippet ? String(input.snippet).trim() : undefined;
  const via = input.via ? String(input.via).trim() : undefined;

  return {
    title,
    url,
    ...(snippet ? { snippet } : {}),
    ...(via ? { via } : {}),
  };
}

function getSourcesFromStructuredPayload(structured: unknown): SourceReference[] {
  if (!Array.isArray(structured)) {
    return [];
  }

  const sources: SourceReference[] = [];
  for (const item of structured) {
    if (!item || typeof item !== "object") continue;
    const mapped = normalizeSource(item as Partial<SourceReference>);
    if (mapped) {
      sources.push(mapped);
    }
  }
  return sources;
}

export function parseWebSearchResult(result: string): SourceReference[] {
  const matches: SourceReference[] = [];
  const blockRegex =
    /\d+\.\s*(.+?)\n\s*URL:\s*(https?:\/\/[^\s]+)\n\s*Snippet:\s*([\s\S]*?)(?=\n\d+\.\s|\s*$)/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(result)) !== null) {
    const source = normalizeSource({
      title: match[1],
      url: match[2],
      snippet: match[3],
      via: "web_search",
    });
    if (source) {
      matches.push(source);
    }
  }

  if (matches.length > 0) {
    return matches;
  }

  const fallback: SourceReference[] = [];
  let urlMatch: RegExpExecArray | null;
  while ((urlMatch = URL_REGEX.exec(result)) !== null) {
    const source = normalizeSource({
      url: urlMatch[1],
      title: urlMatch[1],
      via: "web_search",
    });
    if (source) {
      fallback.push(source);
    }
  }
  return fallback;
}

export function parseWebFetchResult(result: string): SourceReference[] {
  const firstLine = result.split("\n", 1)[0] || "";
  const headerMatch = firstLine.match(/\[\d+\]\s+(https?:\/\/[^\s]+)\s+\(([^)]+)\)/i);

  if (headerMatch) {
    const source = normalizeSource({
      url: headerMatch[1],
      title: headerMatch[1],
      snippet: `Fetched content (${headerMatch[2]})`,
      via: "web_fetch",
    });
    return source ? [source] : [];
  }

  const urlMatch = result.match(/https?:\/\/[^\s<>"')\]]+/i);
  if (!urlMatch) {
    return [];
  }

  const source = normalizeSource({
    url: urlMatch[0],
    title: urlMatch[0],
    via: "web_fetch",
  });
  return source ? [source] : [];
}

export function extractReferencesFromText(content: string, limit = 6): SourceReference[] {
  const sources: SourceReference[] = [];
  let match: RegExpExecArray | null;
  while ((match = URL_REGEX.exec(content)) !== null) {
    const source = normalizeSource({
      url: match[1],
      title: match[1],
      via: "inline",
    });
    if (source) {
      sources.push(source);
    }
    if (sources.length >= limit) {
      break;
    }
  }
  return sources;
}

export function parseToolSources(
  toolName: string,
  result: string,
  structured?: unknown
): SourceReference[] {
  const structuredSources = getSourcesFromStructuredPayload(structured);
  if (structuredSources.length > 0) {
    return structuredSources;
  }

  if (toolName === "web_search") {
    return parseWebSearchResult(result);
  }

  if (toolName === "web_fetch") {
    return parseWebFetchResult(result);
  }

  return [];
}

export function dedupeSources(sources: SourceReference[], limit = 10): SourceReference[] {
  const unique = new Map<string, SourceReference>();
  for (const source of sources) {
    const key = source.url.toLowerCase();
    if (!unique.has(key)) {
      unique.set(key, source);
    }
  }
  return Array.from(unique.values()).slice(0, limit);
}

export function sourceDomain(url: string) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    return hostname || "source";
  } catch {
    return "source";
  }
}
