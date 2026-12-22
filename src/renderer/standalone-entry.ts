import { supportsDecorations } from "../shared/decoration-format.js";
import { collectWidgetUrls, type WidgetConfig } from "../shared/index.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import {
  disposeImage,
  type ImageMap,
  type LoadedImage,
  loadDataUrlImage,
  loadExternalImage,
} from "./images/animated-image.js";
import { canvasPixelRatio, createRenderCache, disposeRenderCache } from "./math.js";

interface StandalonePayload {
  widget: WidgetConfig;
  images?: Record<string, string>;
  referenceSize?: { width: number; height: number };
}

function loadAssets(payload: StandalonePayload, ready: (id: string, image: LoadedImage) => void) {
  for (const [id, data] of Object.entries(payload.images ?? {})) {
    void loadDataUrlImage(data)
      .then((image) => ready(id, image))
      .catch(() => {});
  }

  for (const url of collectWidgetUrls(payload.widget)) {
    if (payload.images?.[url]) continue;
    const loaded = (image: LoadedImage) => ready(url, image);
    void loadExternalImage(url, loaded)
      .then(loaded)
      .catch(() => {});
  }
}

function createSurface({ widget, referenceSize }: StandalonePayload, images: ImageMap) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%;background:transparent";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const cache = createRenderCache();
  let width = 1;
  let height = 1;
  let dpr = 1;

  const resize = () => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    dpr = canvasPixelRatio(window);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };

  const render = (seconds: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // Normalized paths fill the viewport. Scale pixel-based effects uniformly.
    const validRef =
      referenceSize &&
      Number.isFinite(referenceSize.width) &&
      Number.isFinite(referenceSize.height) &&
      referenceSize.width > 0 &&
      referenceSize.height > 0;
    const scale = validRef
      ? Math.max(1e-6, Math.min(width / referenceSize.width, height / referenceSize.height))
      : 1;

    ctx.scale(scale, scale);
    drawWidget(ctx, widget, width / scale, height / scale, seconds, images, cache);
  };

  return { resize, render, cache };
}

function mountStandalonePlayer(payload: StandalonePayload): void {
  const images: ImageMap = {};
  const surface = createSurface(payload, images);
  if (!surface) return;

  const { widget } = payload;
  const { render, resize } = surface;
  const start = performance.now();
  let animated = isWidgetAnimated(widget, images);
  let frame = 0;
  let state: "active" | "suspended" | "closed" = "suspended";

  function schedule() {
    if (state === "active" && !frame) frame = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frame = 0;
    render((now - start) / 1000);
    if (animated) schedule();
  }

  const onResize = () => {
    resize();
    schedule();
  };

  const resume = () => {
    state = "active";
    window.addEventListener("resize", onResize);
    window.addEventListener("pagehide", suspend, { once: true });
    onResize();
  };

  const suspend = (event: PageTransitionEvent) => {
    state = event.persisted ? "suspended" : "closed";
    cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener("resize", onResize);
    if (event.persisted) {
      window.addEventListener("pageshow", resume, { once: true });
      return;
    }

    disposeRenderCache(surface.cache);
    for (const image of Object.values(images)) disposeImage(image);
  };

  resume();
  loadAssets(payload, (id, image) => {
    if (state === "closed") return disposeImage(image);
    images[id] = image;
    // A late animated image can turn a static overlay into a continuous render.
    animated = isWidgetAnimated(widget, images);
    schedule();
  });
}

function boot(): void {
  const dataEl = document.getElementById("tinsl-data");
  if (!dataEl?.textContent) return;

  let payload: StandalonePayload;
  try {
    payload = JSON.parse(dataEl.textContent) as StandalonePayload;
  } catch {
    return;
  }

  if (!supportsDecorations(payload?.widget)) return;

  mountStandalonePlayer(payload);
}

boot();
