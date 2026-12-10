import standaloneRendererScript from "virtual:tinsl-standalone-js";
import { type FramePads, localAssetIds, type WidgetConfig } from "../shared/index.js";
import { blobToDataUrl, getAssetBlob } from "./state/asset-store.js";
import { sanitizeForExport } from "./widget-snapshot.js";

export async function downloadWidgetHtml(widget: WidgetConfig, pads: FramePads): Promise<void> {
  const clean = sanitizeForExport(widget, pads);
  const files: Record<string, string> = {};

  await Promise.all(
    localAssetIds(clean).map(async (id) => {
      const blob = await getAssetBlob(id);
      if (blob) files[id] = await blobToDataUrl(blob);
    }),
  );

  // Escape </script> boundaries inside inline JSON and script tags
  const payload = JSON.stringify({ widget: clean, images: files }).replace(/</g, "\\u003c");
  const script = standaloneRendererScript.replace(/<\/script/gi, "<\\/script");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>tinsl OBS Overlay</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: transparent;
    }
  </style>
</head>
<body>
  <script type="application/json" id="tinsl-data">${payload}</script>
  <script>${script}</script>
</body>
</html>`;

  const blobUrl = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `tinsl-${widget.type === "snow" ? "atmosphere" : "widget"}.html`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
}
