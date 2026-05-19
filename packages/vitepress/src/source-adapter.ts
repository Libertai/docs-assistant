import type {
  PageContent,
  PageMeta,
  SearchResult,
  SourceProvider,
} from "@libertai/docs-assistant-core";

export interface VitepressSourceOptions {
  /**
   * URL of the manifest emitted by `docsAssistantVitePlugin`.
   * Default: "/lda-manifest.json"
   */
  manifestURL?: string;
  /**
   * Reactive accessor for the user's current pathname. Pass `() => useRoute().path`
   * from a Vue component that lives inside the VitePress app.
   */
  getCurrentPath?: () => string | null | undefined;
  /**
   * Custom fetcher (proxy support).
   */
  fetch?: typeof fetch;
}

export function createVitepressSource(
  opts: VitepressSourceOptions = {},
): SourceProvider {
  const manifestURL = opts.manifestURL ?? "/lda-manifest.json";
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
        }),
      );
    },

    async readPage(path) {
      const pages = await loadManifest();
      const candidates = [path, path + "/", path.replace(/\/$/, "")];
      const hit = pages.find((p) => candidates.includes(p.path));
      if (!hit) throw new Error(`page not found: ${path}`);
      return hit;
    },

    async searchDocs(query, { limit = 8 } = {}) {
      const pages = await loadManifest();
      return scanManifest(pages, query, limit);
    },

    getCurrentPage() {
      const path = opts.getCurrentPath?.();
      if (!path) return null;
      return { path, title: path };
    },
  };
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
