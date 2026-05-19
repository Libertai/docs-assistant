import type { SourceProvider } from "./types.js";

export const DEFAULT_SYSTEM_PROMPT = `You are an AI assistant embedded in a documentation website. Your job is to help visitors find answers in the docs.

GUIDELINES
- Use the provided tools to look up information. Do not invent product details.
- Prefer search_docs first to find relevant pages, then read_page for the full content of the most promising one.
- Cite the source pages you used. The UI will render citations from the tool results automatically.
- If the answer is not in the docs, say so plainly. Do not bluff.
- Keep answers short and concrete. Use code blocks for code, bullet lists for steps.
- When the user asks something off-topic for these docs, gently redirect them. If the ABOUT THIS PROJECT block below names a repo or external resource, point them there.`;

export function buildSystemPrompt(
  override: string | undefined,
  source: SourceProvider,
  projectInfo?: string,
): string {
  // Full override skips both the default body and projectInfo — caller is in
  // charge of everything (and is responsible for re-adding context blocks).
  if (override) return appendCurrentPage(override, source);
  let body = DEFAULT_SYSTEM_PROMPT;
  if (projectInfo && projectInfo.trim()) {
    body += `\n\nABOUT THIS PROJECT\n${projectInfo.trim()}`;
  }
  return appendCurrentPage(body, source);
}

function appendCurrentPage(body: string, source: SourceProvider): string {
  const current = source.getCurrentPage?.();
  if (!current) return body;
  return `${body}\n\nCONTEXT: The user is currently viewing the page "${current.title}" (${current.path}). If the question seems related to this page, prefer reading it first.`;
}
