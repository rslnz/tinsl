import { collectWidgetUrls, readWidgetConfig, type WidgetConfig } from "../shared/index.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import {
  disposeImage,
  type ImageMap,
  type LoadedImage,
  loadDataUrlImage,
  loadExternalImage,
} from "./images/animated-image.js";
import { validReference, widgetScale } from "./layer-frame.js";
import { canvasPixelRatio } from "./math.js";
import { createRenderCache, disposeRenderCache } from "./render-cache.js";
import { resizeWidget } from "./resize-widget.js";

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
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  document.body.appendChild(canvas);

  const cache = createRenderCache();
  const ref = referenceSize && validReference({ w: referenceSize.width, h: referenceSize.height });
  const scene = ref ? { ...widget, referenceSize: ref } : widget;

  let projected = scene;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let scale = 1;

  const resize = () => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    dpr = canvasPixelRatio(window);
    scale = widgetScale(scene.referenceSize, width, height);

    projected = resizeWidget(scene, width / scale, height / scale);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
  };

  const render = (seconds: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.scale(scale, scale);
    drawWidget(
      ctx,
      projected,
      width / scale,
      height / scale,
      seconds,
      images,
      cache,
      "empty",
      scale,
    );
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

  const widget = readWidgetConfig(payload?.widget);
  if (widget) mountStandalonePlayer({ ...payload, widget });
}

boot();
