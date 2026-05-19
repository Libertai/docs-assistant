import type { PageContent } from "@libertai/docs-assistant-core";

/**
 * Minimal interface we need from a Fumadocs source loader.
 * Avoids hard dependency on `fumadocs-core` types so the package works
 * across versions and content sources.
 */
export interface FumadocsLikeSource {
  getPages(): Array<{
    url: string;
    file?: { path?: string };
    slugs?: string[];
    data?: {
      title?: string;
      description?: string;
      body?: unknown;
      content?: string;
      structuredData?: { contents?: Array<{ content: string }> };
      toc?: Array<{ title?: unknown; url?: string; depth?: number }>;
    } & Record<string, unknown>;
  }>;
}

export interface RouteHandlerOptions {
  /**
   * Optionally provide a function to extract plain-text body from a page.
   * If omitted, we try structuredData, then `body`, then `content`,
   * stripping basic MDX/HTML tags.
   */
  extractBody?: (
    page: FumadocsLikeSource["getPages"] extends () => Array<infer T> ? T : never,
  ) => string;
}

/**
 * Build a Next.js Route Handler that returns a JSON manifest of all pages
 * with their plain-text bodies. Mount at `app/api/lda/pages/route.ts`:
 *
 *   import { source } from '@/lib/source';
 *   import { createPagesRouteHandler } from '@libertai/docs-assistant-fumadocs/server';
 *   export const GET = createPagesRouteHandler(source);
 */
export function createPagesRouteHandler(
  source: FumadocsLikeSource,
  opts: RouteHandlerOptions = {},
) {
  return async function GET() {
    const pages = source.getPages();
    const out: PageContent[] = pages.map((p) => {
      const data = p.data ?? {};
      const body = opts.extractBody
        ? opts.extractBody(p as any)
        : defaultExtractBody(p);
      const headings = Array.isArray(data.toc)
        ? data.toc
            .map((h, i) => ({
              id:
                (typeof h.url === "string"
                  ? h.url.replace(/^#/, "")
                  : `h-${i}`) || `h-${i}`,
              text: typeof h.title === "string" ? h.title : String(h.title ?? ""),
              depth: typeof h.depth === "number" ? h.depth : 2,
            }))
            .filter((h) => h.text)
        : undefined;
      return {
        path: p.url,
        title: String(data.title ?? p.url),
        description:
          typeof data.description === "string" ? data.description : undefined,
        body,
        headings,
      };
    });
    return Response.json(out, {
      headers: { "cache-control": "public, max-age=300" },
    });
  };
}

function defaultExtractBody(page: any): string {
  const data = page?.data ?? {};
  // 1. Try structuredData (fumadocs-mdx default — pre-extracted plain text)
  const sd = data.structuredData;
  if (sd && Array.isArray(sd.contents)) {
    return sd.contents
      .map((c: any) => (typeof c?.content === "string" ? c.content : ""))
      .filter(Boolean)
      .join("\n\n");
  }
  // 2. Try raw `content` field
  if (typeof data.content === "string") return stripMarkup(data.content);
  // 3. Try `body` field as string
  if (typeof data.body === "string") return stripMarkup(data.body);
  return "";
}

function stripMarkup(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/```[\s\S]*?```/g, (m) => m.slice(3, -3))
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
