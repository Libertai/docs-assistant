# LibertAI Docs Assistant

A drop-in LLM chat assistant for **Fumadocs** and **VitePress** documentation sites, powered by [LibertAI](https://libertai.io)'s OpenAI-compatible inference with tool calling.

The assistant uses the docs site's own search index and page content to answer user questions, with clickable citations linking back to source pages.

## Packages

| Package | Description |
| --- | --- |
| `@libertai/docs-assistant-core` | Framework-neutral LibertAI client, tool runtime, chat engine |
| `@libertai/docs-assistant-react` | React UI (floating widget, streaming, citations, theming) |
| `@libertai/docs-assistant-vue` | Vue 3 UI (same surface as React) |
| `@libertai/docs-assistant-fumadocs` | Fumadocs (Next.js) adapter |
| `@libertai/docs-assistant-vitepress` | VitePress adapter + Vite plugin |

## Quick start — Fumadocs

```tsx
// app/layout.tsx
import { DocsAssistantProvider } from "@libertai/docs-assistant-fumadocs";
import { source } from "@/lib/source";

export default function Layout({ children }) {
  return (
    <DocsAssistantProvider
      source={source}
      config={{ baseURL: "/api/libertai", model: "qwen3.6-27b" }}
    >
      {children}
    </DocsAssistantProvider>
  );
}
```

## Quick start — VitePress

```ts
// .vitepress/config.ts
import { defineConfig } from "vitepress";
import { docsAssistantVitePlugin } from "@libertai/docs-assistant-vitepress";

export default defineConfig({
  vite: { plugins: [docsAssistantVitePlugin()] },
});
```

```ts
// .vitepress/theme/index.ts
import DefaultTheme from "vitepress/theme";
import { installDocsAssistant } from "@libertai/docs-assistant-vitepress";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    installDocsAssistant(app, {
      config: { baseURL: "/api/libertai", model: "qwen3.6-27b" },
    });
  },
};
```

## Security

Read [SECURITY.md](./SECURITY.md) **first**. The browser must never see your LibertAI API key. Run the [reference Node.js proxy](./examples/proxy-node) (plain `node:http`, no framework, no vendor lock-in) or roll your own with the same protections (origin allowlist, IP rate limit, hard request shaping).

## Development

```bash
pnpm install
pnpm build
pnpm mock:libertai    # start mock LibertAI server (deterministic, offline)
pnpm dev:fumadocs     # then open http://localhost:3000
pnpm dev:vitepress    # then open http://localhost:5173
```
