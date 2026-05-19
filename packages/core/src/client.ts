import type { ChatMessage, ToolCall, ToolSchema } from "./types.js";

export interface ClientOptions {
  baseURL?: string;
  apiKey?: string;
  fetch?: typeof fetch;
}

const DEFAULT_BASE_URL = "https://api.libertai.io/v1";

export interface StreamChunk {
  contentDelta?: string;
  toolCallDeltas?: Array<{
    index: number;
    id?: string;
    name?: string;
    argumentsDelta?: string;
  }>;
  finishReason?: string | null;
}

export interface StreamRequest {
  model: string;
  messages: ChatMessage[];
  tools?: ToolSchema[];
  toolChoice?: "auto" | "none" | "required";
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface StreamResult {
  content: string;
  toolCalls: ToolCall[];
  finishReason: string | null;
}

export class LibertAIClient {
  readonly baseURL: string;
  readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: ClientOptions = {}) {
    this.baseURL = (opts.baseURL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.apiKey = opts.apiKey;
    this.fetchImpl = opts.fetch ?? globalThis.fetch.bind(globalThis);
  }

  async *streamChat(req: StreamRequest): AsyncGenerator<StreamChunk> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "text/event-stream",
    };
    if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;

    const body = {
      model: req.model,
      messages: req.messages.map(serializeMessage),
      tools: req.tools,
      tool_choice: req.toolChoice ?? (req.tools ? "auto" : undefined),
      max_tokens: req.maxTokens,
      stream: true,
    };

    const resp = await this.fetchImpl(`${this.baseURL}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: req.signal,
    });

    if (!resp.ok || !resp.body) {
      const text = await resp.text().catch(() => "");
      throw new LibertAIError(resp.status, text || resp.statusText);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let lineEnd: number;
        while ((lineEnd = buffer.indexOf("\n")) !== -1) {
          const rawLine = buffer.slice(0, lineEnd).replace(/\r$/, "");
          buffer = buffer.slice(lineEnd + 1);
          if (!rawLine || rawLine.startsWith(":")) continue;
          if (!rawLine.startsWith("data:")) continue;
          const data = rawLine.slice(5).trim();
          if (data === "[DONE]") return;
          let parsed: any;
          try {
            parsed = JSON.parse(data);
          } catch {
            continue;
          }
          const choice = parsed?.choices?.[0];
          if (!choice) continue;
          const delta = choice.delta ?? {};
          const chunk: StreamChunk = {};
          if (typeof delta.content === "string" && delta.content.length) {
            chunk.contentDelta = delta.content;
          }
          if (Array.isArray(delta.tool_calls) && delta.tool_calls.length) {
            chunk.toolCallDeltas = delta.tool_calls.map((tc: any) => ({
              index: tc.index ?? 0,
              id: tc.id,
              name: tc.function?.name,
              argumentsDelta: tc.function?.arguments,
            }));
          }
          if (choice.finish_reason) chunk.finishReason = choice.finish_reason;
          yield chunk;
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {}
    }
  }

  async chatNonStreaming(
    req: Omit<StreamRequest, "tools" | "toolChoice"> & {
      tools?: ToolSchema[];
      toolChoice?: "auto" | "none" | "required";
    },
  ): Promise<StreamResult> {
    const result: StreamResult = {
      content: "",
      toolCalls: [],
      finishReason: null,
    };
    const toolBuilder = new ToolCallBuilder();
    for await (const chunk of this.streamChat(req)) {
      if (chunk.contentDelta) result.content += chunk.contentDelta;
      if (chunk.toolCallDeltas) toolBuilder.apply(chunk.toolCallDeltas);
      if (chunk.finishReason) result.finishReason = chunk.finishReason;
    }
    result.toolCalls = toolBuilder.finalize();
    return result;
  }
}

export class LibertAIError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(`LibertAI request failed (${status}): ${message.slice(0, 200)}`);
    this.name = "LibertAIError";
  }
}

export class ToolCallBuilder {
  private byIndex = new Map<
    number,
    { id: string; name: string; arguments: string }
  >();

  apply(deltas: NonNullable<StreamChunk["toolCallDeltas"]>): void {
    for (const d of deltas) {
      const slot = this.byIndex.get(d.index) ?? {
        id: "",
        name: "",
        arguments: "",
      };
      if (d.id) slot.id = d.id;
      if (d.name) slot.name = d.name;
      if (d.argumentsDelta) slot.arguments += d.argumentsDelta;
      this.byIndex.set(d.index, slot);
    }
  }

  finalize(): ToolCall[] {
    const out: ToolCall[] = [];
    const keys = [...this.byIndex.keys()].sort((a, b) => a - b);
    for (const k of keys) {
      const s = this.byIndex.get(k)!;
      out.push({
        id: s.id || `call_${k}`,
        type: "function",
        function: { name: s.name, arguments: s.arguments },
      });
    }
    return out;
  }
}

function serializeMessage(m: ChatMessage): Record<string, unknown> {
  const out: Record<string, unknown> = { role: m.role, content: m.content };
  if (m.tool_calls) out.tool_calls = m.tool_calls;
  if (m.tool_call_id) out.tool_call_id = m.tool_call_id;
  if (m.name) out.name = m.name;
  return out;
}
