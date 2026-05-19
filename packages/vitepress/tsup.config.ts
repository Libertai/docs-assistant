import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  sourcemap: true,
  target: "es2022",
  external: [
    "vue",
    "vitepress",
    "node:fs/promises",
    "node:fs",
    "node:path",
    "node:url",
    "fs",
    "path",
    "url",
    "@libertai/docs-assistant-core",
    "@libertai/docs-assistant-vue",
  ],
});
