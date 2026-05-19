export interface PageMeta {
  path: string;
  title: string;
  description?: string;
  section?: string;
}

export interface PageHeading {
  id: string;
  text: string;
  depth: number;
}

export interface PageContent extends PageMeta {
  body: string;
  headings?: PageHeading[];
}

export interface SearchResult {
  path: string;
  title: string;
  snippet: string;
  score?: number;
}

export interface SourceProvider {
  listPages(opts?: { section?: string }): Promise<PageMeta[]>;
  readPage(path: string): Promise<PageContent>;
  searchDocs(query: string, opts?: { limit?: number }): Promise<SearchResult[]>;
  getCurrentPage?(): PageMeta | null | undefined;
}

export type Role = "system" | "user" | "assistant" | "tool";

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ChatMessage {
  role: Role;
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface Citation {
  path: string;
  title: string;
  snippet?: string;
}

export interface UIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  pending?: boolean;
  error?: string;
}

export interface AssistantConfig {
  baseURL?: string;
  apiKey?: string;
  model?: string;
  fetch?: typeof fetch;
  systemPrompt?: string;
  /**
   * Free-form text about the project these docs cover: what it is, who it's
   * for, the repo URL, what's in vs out of scope. Injected into the default
   * system prompt so the model can answer accurately and redirect off-topic
   * questions. Ignored if `systemPrompt` is set (full override).
   *
   * Example:
   *   "HyperSwap — a non-custodial perps/spot DEX on Base.
   *    Repo: https://github.com/hyperswap/hyperswap.
   *    These docs cover the Terminal UI, Vault mechanics, and supported chains.
   *    Out of scope: tokenomics, governance, partner integrations."
   */
  projectInfo?: string;
  maxToolIterations?: number;
  maxTokens?: number;
  suggestedQuestions?: string[];
  persistKey?: string;
  theme?: Partial<Record<string, string>>;
  onCitation?: (c: Citation) => void;
  position?: "bottom-right" | "bottom-left";
  title?: string;
  placeholder?: string;
}

export interface ToolSchema {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}
