import DefaultTheme from "vitepress/theme";
import {
  installDocsAssistant,
  DocsAssistantHost,
} from "@libertai/docs-assistant-vitepress";
import "@libertai/docs-assistant-vue/style.css";
import Layout from "./Layout.vue";

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    installDocsAssistant(app, {
      config: {
        baseURL:
          (import.meta as any).env?.VITE_LIBERTAI_BASE_URL ??
          "http://127.0.0.1:8787/v1",
        model:
          (import.meta as any).env?.VITE_LIBERTAI_MODEL ?? "mock-libertai",
        title: "Ask the docs",
        projectInfo: `HyperSwap — a non-custodial perpetuals + spot DEX with a unified trading terminal.
Repo: https://github.com/hyperswap/hyperswap
These docs cover: the Terminal trading UI, the cross-margin Vault, and supported chains (Base, Arbitrum, Ethereum).
Out of scope: token economics, governance proposals, partner integrations — point users to the repo or Discord for those.`,
        suggestedQuestions: [
          "What is the Terminal?",
          "How does the Vault work?",
          "Which chains are supported?",
        ],
      },
    });
    app.component("DocsAssistantHost", DocsAssistantHost);
  },
};
