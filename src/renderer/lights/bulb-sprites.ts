import { emojiGlyph } from "../../shared/index.js";
import { FLAKE_DRAWERS } from "../atmosphere/flake-sprites.js";
import { type LoadedImage, resolveImageFrame } from "../images/animated-image.js";
import {
  hexToRgb,
  type ImageSprite,
  lruGet,
  lruSet,
  type RenderCache,
  type RenderContext,
  type Sprite,
} from "../math.js";
import { BULB_DRAWERS, drawClassicBulb } from "./bulb-shapes.js";

export function bulbSprite(
  cache: RenderCache,
  size: number,
  color: string,
  glow: number,
  shape = "classic",
): Sprite {
  const key = [shape, Math.round(size * 2) / 2, color, Math.round(glow)].join("|");
  const existing = lruGet(cache.bulbs, key);
  if (existing) return existing;

  const blur = (size * glow) / 160;
  const pad = Math.ceil(1.6 * blur + 3);
  const w = Math.ceil(size * 1.2 + 2 * pad);
  const h = Math.ceil(size * 1.25 + 2 * pad + 2);
  const scale = Math.min(1, 256 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const c = canvas.getContext("2d");

  if (c) {
    c.scale(scale, scale);
    c.translate(w / 2, pad + 1);
    const glyph = emojiGlyph(shape);
    if (glyph) {
      c.shadowColor = color;
      c.shadowBlur = blur * scale;
      c.font = `${Math.round(size * 0.95)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(glyph, 0, size * 0.56);
    } else if (BULB_DRAWERS[shape]) {
      BULB_DRAWERS[shape](c, size, color, blur, scale);
    } else if (FLAKE_DRAWERS[shape]) {
      c.translate(0, size * 0.56);
      c.shadowColor = color;
      c.shadowBlur = blur * scale;
      c.fillStyle = color;
      c.strokeStyle = color;
      FLAKE_DRAWERS[shape](c, size, size * 0.48, color, glow, blur);
    } else {
      drawClassicBulb(c, size, color, blur, scale);
    }
  }

  const sprite: Sprite = {
    canvas,
    x: -w / 2,
    y: -pad - 1,
    w: canvas.width / scale,
    h: canvas.height / scale,
  };
  lruSet(cache.bulbs, key, sprite, 128);
  return sprite;
}

function renderImageBulb(
  frameImg: CanvasImageSource,
  color: string,
  glow: number,
  {
    iw,
    ih,
    blur,
    pad,
    w,
    h,
    scale,
  }: {
    iw: number;
    ih: number;
    blur: number;
    pad: number;
    w: number;
    h: number;
    scale: number;
  },
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const c = canvas.getContext("2d");

  const tint = document.createElement("canvas");
  tint.width = Math.max(1, Math.ceil(iw * scale));
  tint.height = Math.max(1, Math.ceil(ih * scale));
  const tc = tint.getContext("2d");

  if (tc && c) {
    tc.scale(scale, scale);
    tc.drawImage(frameImg, 0, 0, iw, ih);
    if (glow > 0) {
      tc.globalCompositeOperation = "source-atop";
      tc.globalAlpha = Math.min(0.6, 0.16 + (glow / 200) * 0.44);
      tc.fillStyle = color;
      tc.fillRect(0, 0, iw, ih);
    }

    c.scale(scale, scale);
    if (glow > 0) {
      c.save();
      c.shadowColor = color;
      c.shadowBlur = blur * scale;
      c.drawImage(tint, 0, 0, tint.width, tint.height, pad, pad, iw, ih);
      c.restore();

      const cx = pad + iw / 2;
      const cy = pad + ih / 2;
      const rad = Math.max(iw, ih) * 0.52 + blur * 0.65;
      c.save();
      c.globalCompositeOperation = "screen";
      c.globalAlpha = Math.min(0.68, (glow / 100) * 0.55);
      const [r, g, b] = hexToRgb(color, [255, 210, 140]);
      const grad = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(0.55, `rgba(${r},${g},${b},0.4)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      c.fillStyle = grad;
      c.beginPath();
      c.arc(cx, cy, rad, 0, Math.PI * 2);
      c.fill();
      c.restore();
    } else {
      c.drawImage(tint, 0, 0, tint.width, tint.height, pad, pad, iw, ih);
    }
  }

  return canvas;
}

// A local image's src can contain megabytes of base64 data.
const imageKeys = new WeakMap<LoadedImage, number>();
let nextImageKey = 0;

function imageKey(image: LoadedImage): number {
  const key = imageKeys.get(image);
  if (key !== undefined) return key;

  const next = ++nextImageKey;
  imageKeys.set(image, next);
  return next;
}

export function imageBulbSprite(
  cache: RenderCache,
  image: LoadedImage,
  size: number,
  color: string,
  glow: number,
  seconds: number,
): ImageSprite {
  const { img: frameImg, idx: frameIdx } = resolveImageFrame(image, seconds);
  const key = [imageKey(image), frameIdx, Math.round(size * 2) / 2, color, Math.round(glow)].join(
    "|",
  );
  const existing = lruGet(cache.imgBulbs, key);
  if (existing && existing.image === frameImg) return existing;

  const dims = frameImg as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  const natW = dims.naturalWidth || dims.width || 1;
  const natH = dims.naturalHeight || dims.height || 1;
  const iw = (size * natW) / natH;
  const ih = size;
  const blur = (size * glow) / 160;
  const pad = Math.ceil(1.6 * blur + 2);
  const w = Math.ceil(iw + 2 * pad);
  const h = Math.ceil(ih + 2 * pad);
  const scale = Math.min(1, 320 / Math.max(w, h));

  const canvas = renderImageBulb(frameImg, color, glow, { iw, ih, blur, pad, w, h, scale });

  const sprite: ImageSprite = {
    canvas,
    image: frameImg,
    x: -iw / 2 - pad,
    y: -pad,
    w: canvas.width / scale,
    h: canvas.height / scale,
  };
  lruSet(cache.imgBulbs, key, sprite, 120);
  return sprite;
}

export function drawLight(
  rc: RenderContext,
  x: number,
  y: number,
  size: number,
  color: string,
  angle: number,
  image: LoadedImage | null,
  glow: number,
  shape = "classic",
): void {
  const { ctx, cache, seconds, sceneLights } = rc;
  if (!image && ctx.globalAlpha > 0.12) {
    sceneLights.push({
      x,
      y,
      rgb: hexToRgb(color, [255, 220, 140]),
      a: ctx.globalAlpha,
      rad: Math.max(38, size * 2.6 + (glow || 0) * 0.22),
    });
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const sprite = image
    ? imageBulbSprite(cache, image, size, color, glow, seconds)
    : bulbSprite(cache, size, color, glow, shape);
  if (image?._gif || !ctx.imageSmoothingEnabled)
    ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
  else cache.effects.drawBulb(ctx, sprite);

  ctx.restore();
}
