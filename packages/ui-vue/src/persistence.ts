import type { UIMessage } from "@libertai/docs-assistant-core";

const VERSION = 1;
const MAX_MESSAGES = 40;

interface Stored {
  v: number;
  messages: UIMessage[];
}

export function loadHistory(key: string): UIMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Stored;
    if (parsed?.v !== VERSION || !Array.isArray(parsed.messages)) return [];
    return parsed.messages.slice(-MAX_MESSAGES);
  } catch {
    return [];
  }
}

export function saveHistory(key: string, messages: UIMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    const data: Stored = {
      v: VERSION,
      messages: messages.slice(-MAX_MESSAGES),
    };
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

export function clearHistory(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {}
}
