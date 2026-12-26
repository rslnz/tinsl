import { frameDuration, frameIndex, sampleIndices } from "./frame-time.js";
import { decodeGifJs } from "./gif-decoder.js";

export interface AnimFrame {
  bitmap: CanvasImageSource;
  endSec: number;
}

export interface AnimatedFrames {
  frames: AnimFrame[];
  totalSec: number;
}

export interface LoadedImage extends HTMLImageElement {
  _gif?: AnimatedFrames | null;
}

export function frameSize(img: CanvasImageSource): { width: number; height: number } {
  const dims = img as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  return {
    width: dims.naturalWidth || dims.width || 1,
    height: dims.naturalHeight || dims.height || 1,
  };
}

export type ImageMap = Record<string, LoadedImage | undefined>;

interface ImageDecoderTrack {
  frameCount?: number;
}

interface ImageDecoderFrame {
  displayHeight?: number;
  codedHeight?: number;
  duration?: number | null;
  close(): void;
}

interface ImageDecoderLike {
  tracks: {
    ready: Promise<void>;
    selectedTrack?: ImageDecoderTrack | null;
  };
  completed: Promise<void>;
  decode(options: { frameIndex: number }): Promise<{ image: ImageDecoderFrame }>;
  close(): void;
}

type ImageDecoderCtor = new (init: { data: ArrayBuffer; type: string }) => ImageDecoderLike;

function detectAnimMime(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    return "image/gif";
  }

  if (
    b.length >= 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return "image/webp";
  }

  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const hdr = String.fromCharCode(...b.subarray(8, Math.min(b.length, 48)));
    if (hdr.includes("avif") || hdr.includes("avis")) return "image/avif";
  }

  if (b.length >= 40 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const hdr = String.fromCharCode(...b.subarray(8, Math.min(b.length, 96)));
    if (hdr.includes("acTL")) return "image/png";
  }

  return "";
}

function closeFrames(frames: AnimFrame[]): void {
  for (const frame of frames) {
    if ("close" in frame.bitmap) frame.bitmap.close();
  }
}

export function disposeImage(image: LoadedImage | undefined): void {
  if (!image?._gif) return;
  closeFrames(image._gif.frames);
  image._gif = null;
}

function frameBitmap(frame: ImageDecoderFrame): Promise<ImageBitmap> {
  const height = frame.displayHeight || frame.codedHeight || 0;
  const source = frame as unknown as ImageBitmapSource;
  return height > 128
    ? createImageBitmap(source, { resizeHeight: 128, resizeQuality: "medium" })
    : createImageBitmap(source);
}

async function decodeFrames(
  decoder: ImageDecoderLike,
  count: number,
  frames: AnimFrame[],
): Promise<number> {
  const samples = new Set(sampleIndices(count, 64));
  let micros = 0;

  // Timestamps omit zero-delay frames. Read every duration, but retain only sampled bitmaps.
  for (let index = 0; index < count; index++) {
    const { image } = await decoder.decode({ frameIndex: index });
    try {
      micros += frameDuration(image.duration);
      const endSec = micros / 1e6;
      const last = frames.at(-1);
      if (samples.has(index)) frames.push({ bitmap: await frameBitmap(image), endSec });
      else if (last) last.endSec = endSec;
    } finally {
      image.close();
    }
  }

  return micros / 1e6;
}

async function decodeWithImageDecoder(
  buf: ArrayBuffer,
  cleanType: string,
): Promise<AnimatedFrames | null> {
  const g = globalThis as { ImageDecoder?: ImageDecoderCtor };
  if (typeof g.ImageDecoder !== "function") return null;

  const frames: AnimFrame[] = [];
  let dec: InstanceType<ImageDecoderCtor> | null = null;

  try {
    dec = new g.ImageDecoder({ data: buf.slice(0), type: cleanType });
    await dec.tracks.ready;
    await dec.completed;
    const count = dec.tracks.selectedTrack?.frameCount ?? 0;
    if (count <= 1) return null;

    const totalSec = await decodeFrames(dec, count, frames);
    return { frames, totalSec };
  } catch {
    closeFrames(frames);
    return null;
  } finally {
    dec?.close();
  }
}

export async function decodeAnimatedImage(
  buf: ArrayBuffer,
  type?: string,
): Promise<AnimatedFrames | null> {
  const cleanType = detectAnimMime(buf) || (type ?? "").split(";")[0]?.trim().toLowerCase() || "";
  if (!["image/gif", "image/webp", "image/avif", "image/png"].includes(cleanType)) {
    return null;
  }

  const decoded = await decodeWithImageDecoder(buf, cleanType);
  if (decoded) return decoded;

  if (cleanType === "image/gif") {
    try {
      return decodeGifJs(buf);
    } catch {
      return null;
    }
  }

  return null;
}

function loadImgElement(url: string, cors: boolean): Promise<LoadedImage> {
  return new Promise((res, rej) => {
    const img = new Image() as LoadedImage;
    if (cors) img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
}

export async function loadExternalImage(
  url: string,
  onAnimReady?: (image: LoadedImage) => void,
): Promise<LoadedImage> {
  let img: LoadedImage;
  try {
    img = await loadImgElement(url, true);
  } catch {
    img = await loadImgElement(url, false);
  }

  const decodeBg = async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const buf = await res.arrayBuffer();
      const animMime = detectAnimMime(buf);
      if (!animMime) return;
      img._gif = await decodeAnimatedImage(buf, animMime);
      if (img._gif && onAnimReady) onAnimReady(img);
    } catch {
      // Static image fallback when CORS fetch is blocked
    }
  };

  if (onAnimReady) void decodeBg();
  else await decodeBg();
  return img;
}

export async function loadDataUrlImage(dataUrl: string): Promise<LoadedImage> {
  const img = await loadImgElement(dataUrl, false);

  try {
    const blob = await (await fetch(dataUrl)).blob();
    img._gif = await decodeAnimatedImage(await blob.arrayBuffer(), blob.type);
  } catch {
    // Keep static image when animated decoding is unavailable.
  }

  return img;
}

export function resolveImageFrame(
  image: LoadedImage,
  seconds: number,
): { img: CanvasImageSource; idx: number } {
  const g = image._gif;
  if (!g?.frames.length) return { img: image, idx: 0 };
  const idx = frameIndex(g.frames, seconds);
  return { img: g.frames[idx]?.bitmap ?? image, idx };
}
