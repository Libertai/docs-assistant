import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  sourcemap: true,
  target: "es2022",
  external: ["react", "react-dom", "react/jsx-runtime"],
  loader: { ".css": "copy" },
  injectStyle: false,
  onSuccess: async () => {
    const { copyFile } = await import("node:fs/promises");
    await copyFile("src/style.css", "dist/style.css");
  },
});
