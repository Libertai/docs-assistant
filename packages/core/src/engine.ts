import { LibertAIClient, ToolCallBuilder } from "./client.js";
import { runTool, TOOL_SCHEMAS } from "./tools.js";
import { buildSystemPrompt } from "./prompt.js";
import type {
  AssistantConfig,
  ChatMessage,
  Citation,
  SourceProvider,
  ToolCall,
} from "./types.js";

export interface EngineCallbacks {
  onContentDelta?: (delta: string) => void;
  onToolCallStart?: (call: { name: string; argumentsPreview: string }) => void;
  onToolCallEnd?: (call: { name: string; result: unknown }) => void;
  onCitation?: (c: Citation) => void;
  onDone?: (final: { content: string; citations: Citation[] }) => void;
  onError?: (err: Error) => void;
}

export interface EngineRunOptions {
  history: ChatMessage[];
  userMessage: string;
  signal?: AbortSignal;
}

export class Engine {
  private readonly client: LibertAIClient;
  private readonly source: SourceProvider;
  private readonly config: Required<
    Pick<AssistantConfig, "model" | "maxToolIterations" | "maxTokens">
  > &
    AssistantConfig;

  constructor(opts: { source: SourceProvider; config: AssistantConfig }) {
    this.source = opts.source;
    this.config = {
      model: "qwen3.6-27b",
      maxToolIterations: 6,
      maxTokens: 1024,
      ...opts.config,
    };
    this.client = new LibertAIClient({
      baseURL: this.config.baseURL,
      apiKey: this.config.apiKey,
      fetch: this.config.fetch,
    });
  }

  buildInitialMessages(history: ChatMessage[], userMessage: string): ChatMessage[] {
    const sys = buildSystemPrompt(
      this.config.systemPrompt,
      this.source,
      this.config.projectInfo,
    );
    const messages: ChatMessage[] = [
      { role: "system", content: sys },
      ...history,
      { role: "user", content: userMessage },
    ];
    return messages;
  }

  async run(
    opts: EngineRunOptions,
    cb: EngineCallbacks = {},
  ): Promise<{ messages: ChatMessage[]; citations: Citation[] }> {
    const messages = this.buildInitialMessages(opts.history, opts.userMessage);
    const citations: Citation[] = [];
    const seenCitations = new Set<string>();
    const pushCitation = (c: Citation) => {
      if (seenCitations.has(c.path)) return;
      seenCitations.add(c.path);
      citations.push(c);
      cb.onCitation?.(c);
      this.config.onCitation?.(c);
    };

    let finalContent = "";

    for (let i = 0; i < this.config.maxToolIterations; i++) {
      let assistantContent = "";
      const toolBuilder = new ToolCallBuilder();
      let finishReason: string | null = null;

      try {
        for await (const chunk of this.client.streamChat({
          model: this.config.model,
          messages,
          tools: TOOL_SCHEMAS,
          maxTokens: this.config.maxTokens,
          signal: opts.signal,
        })) {
          if (chunk.contentDelta) {
            assistantContent += chunk.contentDelta;
            cb.onContentDelta?.(chunk.contentDelta);
          }
          if (chunk.toolCallDeltas) toolBuilder.apply(chunk.toolCallDeltas);
          if (chunk.finishReason) finishReason = chunk.finishReason;
        }
      } catch (e: any) {
        cb.onError?.(e);
        throw e;
      }

      const toolCalls = toolBuilder.finalize();

      if (toolCalls.length === 0) {
        finalContent = assistantContent;
        messages.push({ role: "assistant", content: assistantContent });
        break;
      }

      messages.push({
        role: "assistant",
        content: assistantContent || null,
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        cb.onToolCallStart?.({
          name: tc.function.name,
          argumentsPreview: tc.function.arguments.slice(0, 120),
        });
        const result = await runTool(
          tc.function.name,
          tc.function.arguments,
          this.source,
        );
        for (const c of result.citations) pushCitation(c);
        cb.onToolCallEnd?.({ name: tc.function.name, result: result.output });
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          name: tc.function.name,
          content: JSON.stringify(result.output),
        });
      }

      if (finishReason && finishReason !== "tool_calls") {
        finalContent = assistantContent;
        break;
      }
    }

    cb.onDone?.({ content: finalContent, citations });
    return { messages, citations };
  }
}

export { TOOL_SCHEMAS } from "./tools.js";
