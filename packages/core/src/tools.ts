import type { SourceProvider, ToolSchema, Citation } from "./types.js";

export const TOOL_SCHEMAS: ToolSchema[] = [
  {
    type: "function",
    function: {
      name: "search_docs",
      description:
        "Search the documentation by keyword. Returns a ranked list of matching pages with short snippets. Use this first when you don't know which page is relevant.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query" },
          limit: {
            type: "number",
            description: "Max results (default 8, max 20)",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_page",
      description:
        "Fetch the full text content of a documentation page by its path. Use after search_docs identifies a likely page.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Page path, e.g. '/apis/text/'",
          },
        },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_pages",
      description:
        "List all documentation pages with titles and descriptions. Useful for getting a high-level overview of what's available.",
      parameters: {
        type: "object",
        properties: {
          section: {
            type: "string",
            description: "Optional section prefix to filter, e.g. '/apis/'",
          },
        },
      },
    },
  },
];

const MAX_PAGE_BODY_CHARS = 16000;

export interface ToolRunResult {
  output: unknown;
  citations: Citation[];
}

export async function runTool(
  name: string,
  rawArgs: string,
  source: SourceProvider,
): Promise<ToolRunResult> {
  let args: any = {};
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    return { output: { error: "invalid_json_arguments" }, citations: [] };
  }

  if (name === "search_docs") {
    const query = String(args.query ?? "").slice(0, 200);
    const limit = Math.min(Math.max(Number(args.limit) || 8, 1), 20);
    const results = await source.searchDocs(query, { limit });
    return {
      output: results.map((r) => ({
        path: r.path,
        title: r.title,
        snippet: r.snippet,
      })),
      citations: results.slice(0, 5).map((r) => ({
        path: r.path,
        title: r.title,
        snippet: r.snippet,
      })),
    };
  }

  if (name === "read_page") {
    const path = String(args.path ?? "");
    if (!path) return { output: { error: "missing_path" }, citations: [] };
    try {
      const page = await source.readPage(path);
      const body =
        page.body.length > MAX_PAGE_BODY_CHARS
          ? page.body.slice(0, MAX_PAGE_BODY_CHARS) + "\n…[truncated]"
          : page.body;
      return {
        output: {
          path: page.path,
          title: page.title,
          description: page.description,
          headings: page.headings,
          body,
        },
        citations: [
          { path: page.path, title: page.title, snippet: page.description },
        ],
      };
    } catch (e: any) {
      return {
        output: { error: "page_not_found", path, message: e?.message },
        citations: [],
      };
    }
  }

  if (name === "list_pages") {
    const section = args.section ? String(args.section) : undefined;
    const pages = await source.listPages({ section });
    return { output: pages, citations: [] };
  }

  return { output: { error: "unknown_tool", name }, citations: [] };
}
