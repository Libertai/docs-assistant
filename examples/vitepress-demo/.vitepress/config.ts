import { defineConfig } from "vitepress";
import { docsAssistantVitePlugin } from "@libertai/docs-assistant-vitepress/vite";

export default defineConfig({
  title: "VitePress demo",
  description: "Demo docs site for the LibertAI docs assistant plugin",
  themeConfig: {
    nav: [
      { text: "Home", link: "/" },
      { text: "Terminal", link: "/docs/terminal" },
      { text: "Vault", link: "/docs/vault" },
    ],
    sidebar: [
      {
        text: "Docs",
        items: [
          { text: "Introduction", link: "/" },
          { text: "Terminal", link: "/docs/terminal" },
          { text: "Vault", link: "/docs/vault" },
        ],
      },
    ],
  },
  vite: {
    plugins: [docsAssistantVitePlugin()],
  },
});
