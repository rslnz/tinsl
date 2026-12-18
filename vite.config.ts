import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build as esbuild } from "esbuild";
import { build, defineConfig, type Plugin, type PreviewServer, type ViteDevServer } from "vite";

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
        absWorkingDir: ROOT_DIR,
        entryPoints: [STANDALONE_ENTRY],
        bundle: true,
        metafile: true,
        format: "iife",
        minify: true,
        target: "es2020",
        write: false,
      });
      // The virtual module contains a string, so Vite cannot see esbuild's imports.
      for (const input of Object.keys(result.metafile.inputs)) {
        this.addWatchFile(path.resolve(ROOT_DIR, input));
      }

      const code = result.outputFiles[0]?.text ?? "";
      return `export default ${JSON.stringify(code)};`;
    },
  };
}

const DOCK_FILE = "tinsl-dock.html";

async function downloadDock(): Promise<string> {
  const result = await build({
    configFile: false,
    root: PAGES,
    base: "/tinsl/",
    publicDir: false,
    logLevel: "error",
    esbuild: { jsx: "automatic", jsxDev: false },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      lib: {
        entry: path.resolve(ROOT_DIR, "src/dashboard/dock/main.tsx"),
        formats: ["iife"],
        name: "tinsl",
      },
      write: false,
      cssMinify: true,
    },
  });
  const bundle = Array.isArray(result) ? result[0] : result;
  if (!bundle || !("output" in bundle)) throw Error("Missing dock bundle");
  const css = bundle.output.find((file) => file.type === "asset" && file.fileName.endsWith(".css"));
  const js = bundle.output.find((file) => file.type === "chunk" && file.isEntry);
  if (js?.type !== "chunk" || css?.type !== "asset") throw Error("Missing dock assets");

  const html = await readFile(path.resolve(PAGES, "dock/index.html"), "utf8");
  return html
    .replace("</head>", () => `<style>${css.source}</style></head>`)
    .replace(
      /<script type="module"[^>]+><\/script>/,
      () => `<script>${js.code.replaceAll("</script", "<\\/script")}</script>`,
    );
}

function dockPlugin(): Plugin {
  return {
    name: "tinsl-dock",
    enforce: "post",
    configureServer(server) {
      const { base } = server.config;
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "";
        const pathname = url.split("?")[0];
        if (pathname === `${base}d/`) req.url = url.replace(pathname, `${base}dock/`);
        if (pathname !== base + DOCK_FILE) return next();
        void downloadDock().then((html) => {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(html);
        }, next);
      });
    },
    async generateBundle(_, bundle) {
      const page = bundle["dock/index.html"];
      if (page?.type !== "asset") throw Error("Missing dock page");
      this.emitFile({ type: "asset", fileName: "d/index.html", source: page.source });
      this.emitFile({ type: "asset", fileName: DOCK_FILE, source: await downloadDock() });
    },
  };
}

// Match the directory redirects used by GitHub Pages, including older OBS URLs.
function directoryRedirects(server: ViteDevServer | PreviewServer): void {
  const { base } = server.config;
  server.middlewares.use((req, res, next) => {
    const url = req.url ?? "";
    const path = url.split("?")[0] ?? "";
    if (!["w", "studio", "d", "dock"].some((name) => path === base + name)) return next();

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
      input: ["index.html", "studio/index.html", "dock/index.html", "w/index.html"].map((file) =>
        path.resolve(PAGES, file),
      ),
    },
  },
  base: process.env.BASE_PATH ?? "/",
  plugins: [
    react(),
    standaloneRendererPlugin(),
    dockPlugin(),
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
