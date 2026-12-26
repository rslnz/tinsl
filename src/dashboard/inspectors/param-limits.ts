import type { Video } from "../../shared/geometry/obs-geometry.js";
import {
  bounds,
  closedPath,
  H,
  isWeather,
  type Kind,
  type Placement,
  pathOf,
  W,
} from "../../shared/scene/scene.js";
import { ruler } from "../../shared/zones/zones.js";

interface RangeLimit {
  min: number;
  max: number;
}

export interface ShapeLimits {
  lightsSpacing: RangeLimit;
  lightsSize: RangeLimit;
  arcs: RangeLimit;
  strandBulbs: (mountLength: number, bulbSize: number) => RangeLimit;
  tinselSize: RangeLimit;
  capDepth: RangeLimit;
  icicleLength: RangeLimit;
  icicleCount: RangeLimit;
  weatherCount: RangeLimit;
  weatherSize: RangeLimit;
}

function clampInt(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function buildLimits(
  width: number,
  height: number,
  length: number,
  strandHeight = height,
): ShapeLimits {
  const minSide = Math.min(width, height);
  const maxSide = Math.max(width, height);
  const area = width * height;

  return {
    lightsSpacing: { min: 12, max: clampInt(length / 3, 40, 240) },
    lightsSize: { min: 8, max: clampInt(maxSide * 0.25, 24, 64) },
    arcs: { min: 1, max: clampInt(maxSide / 60, 2, 16) },
    strandBulbs: (mountLength, bulbSize) => {
      const strandPx = (strandHeight * mountLength) / 100;
      const max = clampInt(strandPx / Math.max(10, bulbSize * 0.7), 3, 24);

      return { min: 1, max };
    },
    tinselSize: { min: 10, max: clampInt(maxSide * 0.2, 20, 56) },
    capDepth: { min: 8, max: clampInt(height * 0.35, 24, 120) },
    icicleLength: { min: 16, max: clampInt(height * 0.45, 32, 160) },
    icicleCount: { min: 4, max: clampInt(width / 12, 8, 100) },
    weatherCount: { min: 10, max: clampInt(600 * Math.sqrt(area / (1920 * 1080)), 40, 600) },
    weatherSize: { min: 4, max: clampInt(minSide * 0.15, 14, 36) },
  };
}

export const DEFAULT_LIMITS = buildLimits(1920, 1080, 6000);

export function shapeLimits(item: Placement, canvasSize: Video, kind?: Kind): ShapeLimits {
  const box = item.points ? bounds(item.points) : item.target.box;
  const width = Math.max(1, (box[2] / W) * canvasSize.width);
  const height = Math.max(1, (box[3] / H) * canvasSize.height);
  const length =
    kind && isWeather(kind)
      ? (width + height) * 2
      : Math.max(1, ruler(pathOf(item), closedPath(item), canvasSize).total);

  // Strands use the target height even when the path itself is horizontal.
  return buildLimits(width, height, length, (item.target.box[3] * canvasSize.height) / H);
}

const GLOW_LEVELS = ["Off", "Subtle", "Soft", "Medium", "Bright", "Max"] as const;
const SPARKLE_LEVELS = ["Off", "Subtle", "Light", "Medium", "Bright", "Max"] as const;
const FULLNESS_LEVELS = ["Sparse", "Light", "Normal", "Full", "Lush"] as const;

export function formatGlow(value: number): string {
  return GLOW_LEVELS[clampInt(value / 20, 0, GLOW_LEVELS.length - 1)] ?? "Medium";
}

export function formatSparkle(value: number): string {
  return SPARKLE_LEVELS[clampInt(value / 20, 0, SPARKLE_LEVELS.length - 1)] ?? "Light";
}

export function formatFullness(value: number): string {
  return FULLNESS_LEVELS[clampInt((value - 50) / 25, 0, FULLNESS_LEVELS.length - 1)] ?? "Normal";
}
