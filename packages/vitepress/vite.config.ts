import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import dts from "vite-plugin-dts";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [vue(), dts({ rollupTypes: true })],
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        vite: resolve(__dirname, "src/vite.ts"),
      },
      formats: ["es"],
    },
    rollupOptions: {
      external: [
        "vue",
        "vite",
        "vitepress",
        /^node:/,
        "@libertai/docs-assistant-core",
        "@libertai/docs-assistant-vue",
      ],
      output: {
        entryFileNames: "[name].js",
      },
    },
    sourcemap: true,
    target: "es2022",
    emptyOutDir: true,
  },
});
