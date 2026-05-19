import type { Plugin } from "vite";
import type { PageContent } from "@libertai/docs-assistant-core";
import { readdir, readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";

export interface VitepressPluginOptions {
  /**
   * Source directory containing `.md` files. Default: `vitepress.srcDir`,
   * which we infer from `vite.config.root` and the standard `.vitepress` layout.
   */
  srcDir?: string;
  /**
   * Output file (relative to `publicDir`). Default: `lda-manifest.json`.
   */
  outFile?: string;
  /**
   * Glob-ish ignore prefixes (relative to srcDir, slash-separated).
   * Defaults to `.vitepress`, `node_modules`, `public`.
   */
  ignore?: string[];
}

/**
 * Vite plugin for VitePress: walks the docs source directory, extracts a
 * plain-text manifest of pages, and writes it into the `public/` folder so
 * the assistant can fetch it as a static JSON.
 *
 * Runs at both dev (buildStart) and build time.
 */
export function docsAssistantVitePlugin(
  opts: VitepressPluginOptions = {},
): Plugin {
  const outFile = opts.outFile ?? "lda-manifest.json";
  const ignore = opts.ignore ?? [".vitepress", "node_modules", "public"];

  let srcDir = "";
  let publicDir = "";

  return {
    name: "libertai-docs-assistant-vitepress",
    configResolved(cfg) {
      srcDir = opts.srcDir ?? cfg.root;
      publicDir = cfg.publicDir;
    },
    async buildStart() {
      try {
        await mkdir(publicDir, { recursive: true });
        const pages = await scanDir(srcDir, srcDir, ignore);
        await writeFile(
          join(publicDir, outFile),
          JSON.stringify(pages, null, 0),
          "utf8",
        );
      } catch (e) {
        this.warn(
          `[libertai-docs-assistant] failed to build manifest: ${
            (e as Error).message
          }`,
        );
      }
    },
    configureServer(server) {
      // Re-emit manifest on .md changes during dev.
      server.watcher.on("change", async (file) => {
        if (!file.endsWith(".md")) return;
        try {
          const pages = await scanDir(srcDir, srcDir, ignore);
          await writeFile(
            join(publicDir, outFile),
            JSON.stringify(pages, null, 0),
            "utf8",
          );
        } catch {}
      });
    },
  };
}

async function scanDir(
  root: string,
  dir: string,
  ignore: string[],
): Promise<PageContent[]> {
  const out: PageContent[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    if (ignore.includes(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...(await scanDir(root, full, ignore)));
      continue;
    }
    if (!e.name.endsWith(".md")) continue;
    try {
      const raw = await readFile(full, "utf8");
      const page = parseMarkdown(raw, root, full);
      if (page) out.push(page);
    } catch {}
  }
  return out;
}

function parseMarkdown(
  raw: string,
  root: string,
  full: string,
): PageContent | null {
  const fm = parseFrontmatter(raw);
  const body = stripMarkdown(fm.body);
  if (!body.trim()) return null;

  const rel = relative(root, full).split(sep).join("/");
  // Drop the .md extension; index.md -> "/", foo.md -> "/foo", foo/index.md -> "/foo/"
  let path = "/" + rel;
  if (path.endsWith("/index.md")) path = path.slice(0, -"index.md".length);
  else if (path.endsWith(".md")) path = path.slice(0, -3);
  if (!path.startsWith("/")) path = "/" + path;
  if (path === "") path = "/";

  const firstHeading = body.match(/^([A-Z].{2,120})$/m)?.[1];
  const title =
    (typeof fm.frontmatter.title === "string" && fm.frontmatter.title) ||
    firstHeading ||
    path;
  const description =
    typeof fm.frontmatter.description === "string"
      ? fm.frontmatter.description
      : undefined;
  const headings = extractHeadings(fm.body);

  return { path, title, description, body, headings };
}

function parseFrontmatter(raw: string): {
  frontmatter: Record<string, unknown>;
  body: string;
} {
  if (!raw.startsWith("---")) return { frontmatter: {}, body: raw };
  const end = raw.indexOf("\n---", 3);
  if (end === -1) return { frontmatter: {}, body: raw };
  const fmRaw = raw.slice(3, end).trim();
  const body = raw.slice(end + 4).replace(/^\r?\n/, "");
  const frontmatter: Record<string, unknown> = {};
  for (const line of fmRaw.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (!m) continue;
    let v: any = m[2].trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    frontmatter[m[1]] = v;
  }
  return { frontmatter, body };
}

function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, (m) => m.slice(3, -3))
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#+\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s*[-*+]\s+/gm, "- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractHeadings(
  md: string,
): Array<{ id: string; text: string; depth: number }> {
  const out: Array<{ id: string; text: string; depth: number }> = [];
  for (const line of md.split(/\r?\n/)) {
    const m = line.match(/^(#{1,4})\s+(.+?)\s*$/);
    if (!m) continue;
    const depth = m[1].length;
    const text = m[2].replace(/[`*_]/g, "").trim();
    const id = text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");
    out.push({ id, text, depth });
  }
  return out;
}
