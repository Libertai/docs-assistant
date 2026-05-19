import type {
  PageMeta,
  PageContent,
  SearchResult,
  SourceProvider,
} from "@libertai/docs-assistant-core";

export interface FumadocsClientSourceOptions {
  /**
   * URL of the manifest endpoint. Should return a JSON array of `PageContent`.
   * Default: "/api/lda/pages"
   */
  manifestURL?: string;
  /**
   * URL of the search endpoint. Should accept ?query=... and return
   * a JSON array of `SearchResult`. If omitted, falls back to substring
   * matching over the manifest (fine for small docs).
   * Default: "/api/search"  (the Fumadocs default Orama route)
   */
  searchURL?: string;
  /**
   * Function returning the user's current path (for context injection).
   */
  getCurrentPath?: () => string | null | undefined;
  /**
   * Custom fetcher (proxy support).
   */
  fetch?: typeof fetch;
}

/**
 * Client-side SourceProvider for Fumadocs.
 * Loads a manifest of all pages once, then serves listPages/readPage from memory.
 * Search hits the Fumadocs /api/search endpoint if available, else falls back
 * to a simple in-memory match.
 */
export function createFumadocsSource(
  opts: FumadocsClientSourceOptions = {},
): SourceProvider {
  const manifestURL = opts.manifestURL ?? "/api/lda/pages";
  const searchURL = opts.searchURL ?? "/api/search";
  const fetchImpl = opts.fetch ?? globalThis.fetch.bind(globalThis);

  let manifestPromise: Promise<PageContent[]> | null = null;
  const loadManifest = () => {
    if (!manifestPromise) {
      manifestPromise = fetchImpl(manifestURL)
        .then((r) => {
          if (!r.ok) throw new Error(`manifest fetch failed: ${r.status}`);
          return r.json() as Promise<PageContent[]>;
        })
        .catch((err) => {
          manifestPromise = null;
          throw err;
        });
    }
    return manifestPromise;
  };

  return {
    async listPages({ section } = {}) {
      const pages = await loadManifest();
      const filtered = section
        ? pages.filter((p) => p.path.startsWith(section))
        : pages;
      return filtered.map(
        (p): PageMeta => ({
          path: p.path,
          title: p.title,
          description: p.description,
          section: p.section,
        }),
      );
    },

    async readPage(path) {
      const pages = await loadManifest();
      const hit = pages.find((p) => p.path === path);
      if (!hit) throw new Error(`page not found: ${path}`);
      return hit;
    },

    async searchDocs(query, { limit = 8 } = {}) {
      // Try Fumadocs /api/search first
      try {
        const url = new URL(searchURL, window.location.origin);
        url.searchParams.set("query", query);
        const r = await fetchImpl(url.toString());
        if (r.ok) {
          const data = (await r.json()) as unknown;
          const mapped = mapFumadocsSearchResults(data, limit);
          if (mapped.length > 0) return mapped;
        }
      } catch {}
      // Fallback: substring scan
      const pages = await loadManifest();
      return scanManifest(pages, query, limit);
    },

    getCurrentPage() {
      const path = opts.getCurrentPath?.();
      if (!path) return null;
      // We can't await here, but if the manifest is already loaded, look up title.
      if (manifestPromise) {
        // best-effort sync lookup via cached promise
        // (Promise is not sync; just return path-based stub)
      }
      return { path, title: path };
    },
  };
}

function mapFumadocsSearchResults(data: unknown, limit: number): SearchResult[] {
  if (!Array.isArray(data)) return [];
  const out: SearchResult[] = [];
  for (const item of data as any[]) {
    if (!item) continue;
    // Fumadocs/Orama returns `{ id, url, content, type: 'page'|'heading'|'text' }`
    const path = item.url ?? item.path ?? item.id;
    if (typeof path !== "string") continue;
    const title = item.title ?? item.name ?? path;
    const snippet =
      typeof item.content === "string"
        ? item.content.slice(0, 200)
        : item.snippet ?? "";
    out.push({ path, title, snippet, score: item.score });
    if (out.length >= limit) break;
  }
  return out;
}

function scanManifest(
  pages: PageContent[],
  query: string,
  limit: number,
): SearchResult[] {
  const q = query.toLowerCase();
  const scored: Array<{ p: PageContent; score: number; idx: number }> = [];
  for (const p of pages) {
    const hay = (
      p.title +
      "\n" +
      (p.description ?? "") +
      "\n" +
      p.body
    ).toLowerCase();
    const idx = hay.indexOf(q);
    if (idx === -1) continue;
    let score = 0;
    if (p.title.toLowerCase().includes(q)) score += 5;
    if ((p.description ?? "").toLowerCase().includes(q)) score += 2;
    score += 1;
    scored.push({ p, score, idx });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ p, score, idx }) => ({
    path: p.path,
    title: p.title,
    snippet: p.body.slice(Math.max(0, idx - 40), idx + 160),
    score,
  }));
}
