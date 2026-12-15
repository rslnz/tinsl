import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build as esbuild } from "esbuild";
import { defineConfig, type Plugin } from "vite";

const VIRTUAL_ID = "virtual:tinsl-standalone-js";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const STANDALONE_ENTRY = path.resolve(ROOT_DIR, "src/renderer/standalone-entry.ts");

function standaloneRendererPlugin(): Plugin {
  return {
    name: "tinsl-standalone-renderer",
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
      return null;
    },
    async load(id) {
      if (id !== RESOLVED_ID) return null;
      const result = await esbuild({
        entryPoints: [STANDALONE_ENTRY],
        bundle: true,
        format: "iife",
        minify: true,
        target: "es2020",
        write: false,
      });
      const code = result.outputFiles[0]?.text ?? "";
      return `export default ${JSON.stringify(code)};`;
    },
  };
}

export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), standaloneRendererPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
});
