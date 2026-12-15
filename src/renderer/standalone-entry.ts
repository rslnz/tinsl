import { collectWidgetUrls, type WidgetConfig } from "../shared/index.js";
import {
  decodeAnimatedImage,
  type ImageMap,
  type LoadedImage,
  loadExternalImage,
} from "./animated-image.js";
import { canvasPixelRatio } from "./canvas-size.js";
import { drawWidget, isWidgetAnimated } from "./draw-widget.js";
import { createRenderCache } from "./math.js";

interface StandalonePayload {
  widget: WidgetConfig;
  images?: Record<string, string>;
  referenceSize?: { width: number; height: number };
}

async function loadDataUrlAsset(dataUrl: string): Promise<LoadedImage> {
  const img = await new Promise<LoadedImage>((resolve, reject) => {
    const el = new Image() as LoadedImage;
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  try {
    const buf = await (await fetch(dataUrl)).arrayBuffer();
    img._gif = await decodeAnimatedImage(buf);
  } catch {
    // Keep static image when animated decoding is unavailable
  }

  return img;
}

async function loadAllAssets(payload: StandalonePayload): Promise<ImageMap> {
  const images: ImageMap = {};
  const tasks: Promise<void>[] = [];

  for (const [id, dataUrl] of Object.entries(payload.images ?? {})) {
    tasks.push(
      loadDataUrlAsset(dataUrl)
        .then((img) => {
          images[id] = img;
        })
        .catch(() => {}),
    );
  }

  for (const url of collectWidgetUrls(payload.widget)) {
    if (images[url]) continue;

    tasks.push(
      loadExternalImage(url)
        .then((img) => {
          images[url] = img;
        })
        .catch(() => {}),
    );
  }

  await Promise.all(tasks);
  return images;
}

function mountStandalonePlayer(
  { widget, referenceSize }: StandalonePayload,
  images: ImageMap,
): void {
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

  const animated = isWidgetAnimated(widget, images);
  const start = performance.now();
  let frame = 0;

  const tick = (now: number) => {
    render((now - start) / 1000);

    if (animated) frame = requestAnimationFrame(tick);
  };

  const onResize = () => {
    resize();
    if (!animated) render(0);
  };

  const resume = () => {
    resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("pagehide", suspend, { once: true });
    frame = requestAnimationFrame(tick);
  };

  const suspend = (event: PageTransitionEvent) => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", onResize);
    if (event.persisted) window.addEventListener("pageshow", resume, { once: true });
  };

  resume();
}

async function boot(): Promise<void> {
  const dataEl = document.getElementById("tinsl-data");
  if (!dataEl?.textContent) return;

  let payload: StandalonePayload;
  try {
    payload = JSON.parse(dataEl.textContent) as StandalonePayload;
  } catch {
    return;
  }

  if (!payload?.widget) return;

  const images = await loadAllAssets(payload);
  mountStandalonePlayer(payload, images);
}

void boot();
