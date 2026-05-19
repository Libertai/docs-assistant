import { computed, reactive, ref, shallowRef, watch } from "vue";
import {
  Engine,
  type AssistantConfig,
  type ChatMessage,
  type Citation,
  type SourceProvider,
  type UIMessage,
} from "@libertai/docs-assistant-core";
import { clearHistory, loadHistory, saveHistory } from "./persistence.js";

let __idCounter = 0;
const nextId = () => `m_${Date.now()}_${++__idCounter}`;

export interface UseChatOptions {
  source: SourceProvider;
  config: AssistantConfig;
}

function uiToChatHistory(messages: UIMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (m.error) continue;
    out.push({ role: m.role, content: m.content });
  }
  return out;
}

export function useChat({ source, config }: UseChatOptions) {
  const persistKey =
    config.persistKey ??
    (typeof window !== "undefined"
      ? `lda:${window.location.host}`
      : "lda:default");

  const messages = reactive<UIMessage[]>(loadHistory(persistKey));
  const isStreaming = ref(false);
  const error = ref<string | null>(null);
  const engine = shallowRef(new Engine({ source, config }));
  let abortController: AbortController | null = null;

  watch(
    () => messages.length,
    () => {
      saveHistory(persistKey, messages.slice());
    },
  );
  watch(
    () => messages.map((m) => m.content + (m.pending ? "*" : "")).join("|"),
    () => {
      saveHistory(persistKey, messages.slice());
    },
  );

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isStreaming.value) return;
    error.value = null;

    const userMsg: UIMessage = {
      id: nextId(),
      role: "user",
      content: trimmed,
    };
    const assistantMsg: UIMessage = reactive({
      id: nextId(),
      role: "assistant" as const,
      content: "",
      pending: true,
      citations: [] as Citation[],
    }) as UIMessage;

    const historyBefore = messages.slice();
    messages.push(userMsg, assistantMsg);
    isStreaming.value = true;

    const controller = new AbortController();
    abortController = controller;

    try {
      await engine.value.run(
        {
          history: uiToChatHistory(historyBefore),
          userMessage: trimmed,
          signal: controller.signal,
        },
        {
          onContentDelta: (delta) => {
            assistantMsg.content = (assistantMsg.content ?? "") + delta;
          },
          onCitation: (c) => {
            const next = [...(assistantMsg.citations ?? []), c];
            assistantMsg.citations = next;
          },
        },
      );
      assistantMsg.pending = false;
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      error.value = msg;
      assistantMsg.pending = false;
      assistantMsg.error = msg;
    } finally {
      isStreaming.value = false;
      abortController = null;
    }
  }

  function cancel() {
    abortController?.abort();
  }

  function clear() {
    messages.splice(0, messages.length);
    clearHistory(persistKey);
    error.value = null;
  }

  return {
    messages,
    isStreaming,
    error,
    send,
    cancel,
    clear,
    suggested: computed(() => config.suggestedQuestions ?? []),
  };
}
