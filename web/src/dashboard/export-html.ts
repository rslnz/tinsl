import { type FramePads, localAssetIds, type WidgetConfig } from "@tinsl/shared";
import { blobToDataUrl, getAssetBlob } from "./state/asset-store.js";

function sanitizeForExport(widget: WidgetConfig, pads: FramePads): WidgetConfig {
  const clean = structuredClone(widget);
  if (clean.type === "decor" || clean.type === "frame") {
    clean.pads = pads;
    delete clean.pad;
    clean.tracks = clean.tracks
      .filter((t) => t.visible !== false)
      .map((t) => ({
        ...t,
        effects: t.effects.filter((e) => e.visible !== false),
      }));
  }
  return clean;
}

export async function downloadWidgetHtml(
  widget: WidgetConfig,
  pads: FramePads,
  origin: string,
): Promise<void> {
  const clean = sanitizeForExport(widget, pads);
  const files: Record<string, string> = {};

  await Promise.all(
    localAssetIds(clean).map(async (id) => {
      const blob = await getAssetBlob(id);
      if (blob) files[id] = await blobToDataUrl(blob);
    }),
  );

  const payload = JSON.stringify({ widget: clean, images: files }).replace(/</g, "\\u003c");
  const playerUrl = `${origin}/w?embed=1`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>tinsl OBS Overlay</title>
  <style>
    html, body, iframe {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      border: 0;
      overflow: hidden;
      background: transparent;
      display: block;
    }
  </style>
</head>
<body>
  <iframe id="p" src="${playerUrl}" allowtransparency="true"></iframe>
  <script type="application/json" id="tinsl-data">${payload}</script>
  <script>
    (function () {
      var frame = document.getElementById("p");
      var payload = JSON.parse(document.getElementById("tinsl-data").textContent);
      function send() {
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ type: "tinsl:load", payload: payload }, "*");
        }
      }
      frame.addEventListener("load", send);
      window.addEventListener("message", function (e) {
        if (e.data && e.data.type === "tinsl:ready") send();
      });
    })();
  </script>
</body>
</html>`;

  const blobUrl = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `tinsl-${widget.type === "snow" ? "atmosphere" : "decor"}.html`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
}
