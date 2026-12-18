import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build as esbuild } from "esbuild";
import { defineConfig, type Plugin, type PreviewServer, type ViteDevServer } from "vite";

const VIRTUAL_ID = "virtual:tinsl-standalone-js";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PAGES = path.resolve(ROOT_DIR, "pages");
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

// Match the directory redirects used by GitHub Pages, including older OBS URLs.
function directoryRedirects(server: ViteDevServer | PreviewServer): void {
  const { base } = server.config;
  server.middlewares.use((req, res, next) => {
    const url = req.url ?? "";
    const path = url.split("?")[0];
    if (path !== `${base}w` && path !== `${base}studio`) return next();

    res.writeHead(301, { Location: url.replace(path, `${path}/`) });
    res.end();
  });
}

export default defineConfig({
  root: PAGES,
  appType: "mpa",
  envDir: ROOT_DIR,
  publicDir: path.resolve(ROOT_DIR, "public"),
  resolve: {
    alias: { "/src": path.resolve(ROOT_DIR, "src") },
  },
  build: {
    outDir: path.resolve(ROOT_DIR, "dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: ["index.html", "studio/index.html", "w/index.html"].map((file) =>
        path.resolve(PAGES, file),
      ),
    },
  },
  base: process.env.BASE_PATH ?? "/",
  plugins: [
    react(),
    standaloneRendererPlugin(),
    {
      name: "tinsl-directories",
      configureServer: directoryRedirects,
      configurePreviewServer: directoryRedirects,
    },
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
});
