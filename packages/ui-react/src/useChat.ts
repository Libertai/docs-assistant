import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Engine,
  type AssistantConfig,
  type ChatMessage,
  type Citation,
  type SourceProvider,
  type UIMessage,
} from "@libertai/docs-assistant-core";
import { loadHistory, saveHistory, clearHistory } from "./persistence.js";

let __idCounter = 0;
const nextId = () => `m_${Date.now()}_${++__idCounter}`;

export interface UseChatOptions {
  source: SourceProvider;
  config: AssistantConfig;
}

export interface UseChatReturn {
  messages: UIMessage[];
  isStreaming: boolean;
  error: string | null;
  send: (text: string) => Promise<void>;
  cancel: () => void;
  clear: () => void;
  suggested: string[];
}

function uiToChatHistory(messages: UIMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const m of messages) {
    if (m.error) continue;
    out.push({ role: m.role, content: m.content });
  }
  return out;
}

export function useChat({ source, config }: UseChatOptions): UseChatReturn {
  const persistKey = useMemo(
    () =>
      config.persistKey ??
      (typeof window !== "undefined"
        ? `lda:${window.location.host}`
        : "lda:default"),
    [config.persistKey],
  );

  const [messages, setMessages] = useState<UIMessage[]>(() =>
    loadHistory(persistKey),
  );
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const engineRef = useRef<Engine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new Engine({ source, config });
  }

  useEffect(() => {
    saveHistory(persistKey, messages);
  }, [persistKey, messages]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;
      setError(null);

      const userMsg: UIMessage = {
        id: nextId(),
        role: "user",
        content: trimmed,
      };
      const assistantMsg: UIMessage = {
        id: nextId(),
        role: "assistant",
        content: "",
        pending: true,
        citations: [],
      };

      const historyBefore = messages.slice();
      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      const updateAssistant = (patch: Partial<UIMessage>) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsg.id ? { ...m, ...patch } : m)),
        );
      };

      const citations: Citation[] = [];

      try {
        await engineRef.current!.run(
          {
            history: uiToChatHistory(historyBefore),
            userMessage: trimmed,
            signal: controller.signal,
          },
          {
            onContentDelta: (delta) => {
              assistantMsg.content += delta;
              updateAssistant({ content: assistantMsg.content });
            },
            onCitation: (c) => {
              citations.push(c);
              updateAssistant({ citations: [...citations] });
            },
          },
        );
        updateAssistant({ pending: false });
      } catch (e: any) {
        const msg = e?.message ?? String(e);
        setError(msg);
        updateAssistant({ pending: false, error: msg });
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [isStreaming, messages],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clear = useCallback(() => {
    setMessages([]);
    clearHistory(persistKey);
    setError(null);
  }, [persistKey]);

  const suggested = config.suggestedQuestions ?? [];

  return { messages, isStreaming, error, send, cancel, clear, suggested };
}
