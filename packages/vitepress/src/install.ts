import type { App } from "vue";
import type { AssistantConfig } from "@libertai/docs-assistant-core";
import { DocsAssistant } from "@libertai/docs-assistant-vue";
import {
  createVitepressSource,
  type VitepressSourceOptions,
} from "./source-adapter.js";

export interface InstallOptions {
  config: AssistantConfig;
  source?: VitepressSourceOptions;
}

/**
 * Convenience helper to register the assistant globally and provide a
 * pre-wired source. Call from `.vitepress/theme/index.ts`:
 *
 *   enhanceApp({ app }) {
 *     installDocsAssistant(app, { config: { ... } });
 *   }
 *
 * Then add `<DocsAssistant />` to your theme's layout slot.
 */
export function installDocsAssistant(app: App, opts: InstallOptions) {
  const source = createVitepressSource(opts.source);
  app.provide("__lda_source", source);
  app.provide("__lda_config", opts.config);
  app.component("DocsAssistant", DocsAssistant);
}
