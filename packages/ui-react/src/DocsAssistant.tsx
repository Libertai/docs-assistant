import { useEffect, useRef, useState, type CSSProperties } from "react";
import type {
  AssistantConfig,
  Citation,
  SourceProvider,
  UIMessage,
} from "@libertai/docs-assistant-core";
import { useChat } from "./useChat.js";
import { Markdown } from "./Markdown.js";

export interface DocsAssistantProps {
  source: SourceProvider;
  config: AssistantConfig;
  className?: string;
}

export function DocsAssistant({
  source,
  config,
  className,
}: DocsAssistantProps) {
  const [open, setOpen] = useState(false);
  const chat = useChat({ source, config });
  const position = config.position ?? "bottom-right";
  const themeStyle = themeToStyle(config.theme);
  const title = config.title ?? "Ask the docs";
  const placeholder = config.placeholder ?? "Ask a question...";

  return (
    <div
      data-testid="lda-root"
      className={
        "lda-root lda-" +
        position +
        (className ? " " + className : "")
      }
      style={themeStyle}
    >
      {open ? (
        <ChatPanel
          chat={chat}
          title={title}
          placeholder={placeholder}
          onClose={() => setOpen(false)}
        />
      ) : (
        <LauncherButton onClick={() => setOpen(true)} title={title} />
      )}
    </div>
  );
}

function themeToStyle(
  theme: AssistantConfig["theme"],
): CSSProperties | undefined {
  if (!theme) return undefined;
  const style: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme)) {
    if (v == null) continue;
    style[k.startsWith("--") ? k : `--${k}`] = String(v);
  }
  return style as CSSProperties;
}

function LauncherButton({
  onClick,
  title,
}: {
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      className="lda-launcher"
      data-testid="lda-launcher"
      onClick={onClick}
      aria-label={title}
    >
      <SparkleIcon />
      <span>{title}</span>
    </button>
  );
}

function SparkleIcon() {
  return (
    <svg
      className="lda-launcher-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </svg>
  );
}

function ChatPanel({
  chat,
  onClose,
  title,
  placeholder,
}: {
  chat: ReturnType<typeof useChat>;
  onClose: () => void;
  title: string;
  placeholder: string;
}) {
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  const onSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    void chat.send(t);
  };

  return (
    <div className="lda-panel" role="dialog" aria-label={title}>
      <header className="lda-header">
        <div className="lda-title">{title}</div>
        <div className="lda-header-actions">
          {chat.messages.length > 0 && (
            <button
              type="button"
              className="lda-icon-button"
              onClick={chat.clear}
              aria-label="Clear conversation"
              title="Clear"
            >
              ⟲
            </button>
          )}
          <button
            type="button"
            className="lda-icon-button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
          >
            ✕
          </button>
        </div>
      </header>

      <div className="lda-messages" ref={scrollRef} data-testid="lda-messages">
        {chat.messages.length === 0 ? (
          <EmptyState chat={chat} onPick={(q) => chat.send(q)} />
        ) : (
          chat.messages.map((m) => <Message key={m.id} message={m} />)
        )}
      </div>

      <form className="lda-composer" onSubmit={onSubmit}>
        <textarea
          className="lda-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          rows={1}
          data-testid="lda-input"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSubmit();
            }
          }}
        />
        {chat.isStreaming ? (
          <button
            type="button"
            className="lda-send"
            onClick={chat.cancel}
            data-testid="lda-cancel"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            className="lda-send"
            disabled={!text.trim()}
            data-testid="lda-send"
          >
            Send
          </button>
        )}
      </form>
    </div>
  );
}

function EmptyState({
  chat,
  onPick,
}: {
  chat: ReturnType<typeof useChat>;
  onPick: (q: string) => void;
}) {
  return (
    <div className="lda-empty">
      <div>
        Hi! I can search and read these docs to answer your questions. What
        would you like to know?
      </div>
      {chat.suggested.length > 0 && (
        <div className="lda-suggested" data-testid="lda-suggested">
          {chat.suggested.map((q) => (
            <button
              key={q}
              type="button"
              className="lda-chip"
              onClick={() => onPick(q)}
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Message({ message }: { message: UIMessage }) {
  const isUser = message.role === "user";
  return (
    <div
      className={"lda-msg " + (isUser ? "lda-msg-user" : "lda-msg-assistant")}
      data-testid={"lda-msg-" + message.role}
    >
      <div
        className={
          "lda-bubble" +
          (message.pending ? " lda-cursor" : "") +
          (isUser ? "" : " lda-bubble-md")
        }
      >
        {isUser ? (
          message.content
        ) : message.content ? (
          <Markdown source={message.content} />
        ) : message.pending ? (
          " "
        ) : null}
      </div>
      {!isUser && message.citations && message.citations.length > 0 && (
        <Citations citations={message.citations} />
      )}
      {message.error && <div className="lda-error">Error: {message.error}</div>}
    </div>
  );
}

function Citations({ citations }: { citations: Citation[] }) {
  return (
    <div className="lda-citations" data-testid="lda-citations">
      {citations.map((c) => (
        <a
          key={c.path}
          href={c.path}
          className="lda-citation"
          title={c.snippet}
        >
          📄 {c.title}
        </a>
      ))}
    </div>
  );
}
