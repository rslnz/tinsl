import { distribute, type Point2D } from "../../shared/index.js";
import {
  mixRgb,
  noise,
  pickIndex,
  type RenderContext,
  type Rgb,
  type TinselReflection,
} from "../math.js";

export const TINSEL_TWIST_FREQ = 0.28;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TINSEL_FOIL_STEP_SCALE = 0.72;
const TINSEL_SPECULAR_SHIMMER_EXP = 4;

export interface TinselRunStyle {
  subRadius: number;
  paletteRgb: readonly Rgb[];
  baseRgb: Rgb;
  coreDark: string;
  shadeCol: string;
  colorMode: string;
  jitter: number;
  sparkle: number;
  strandW: number;
  step: number;
}

export function drawTinselGlintStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sr: number,
  alpha: number,
  color: string,
  lineWidth: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x - sr, y);
  ctx.lineTo(x + sr, y);
  ctx.moveTo(x, y - sr);
  ctx.lineTo(x, y + sr);
  ctx.stroke();
  ctx.restore();
}

interface Foil extends TinselReflection {
  phase: number;
  width: number;
  lightSide: number;
  dark: string;
}

export function buildFoil(
  curve: readonly Point2D[],
  cRun: number,
  runSeed: number,
  st: TinselRunStyle,
): Foil[] {
  const colorState = { prev: -1 };
  const foil: Foil[] = [];

  distribute(curve, st.step * TINSEL_FOIL_STEP_SCALE, st.step * 0.35, (x, y, dx, dy, i) => {
    const twist = Math.sin(i * TINSEL_TWIST_FREQ + 0.8);
    const side = i % 2 ? 1 : -1;
    const n1 = noise(i * 5 + 1, runSeed);
    const n2 = noise(i * 5 + 2, runSeed);
    const n3 = noise(i * 5 + 3, runSeed);
    const env = 0.68 + 0.32 * Math.abs(twist);
    const len = st.subRadius * env * (0.58 + n1 * (0.34 + st.jitter * 0.26)) * side;
    const forward = (0.22 + twist * 0.16 + (n2 - 0.5) * (0.24 + st.jitter * 0.38)) * Math.abs(len);
    const bend = (n3 - 0.5) * (0.22 + st.jitter * 0.28) * Math.abs(len);
    const cIdx = pickIndex(i + cRun, st.paletteRgb.length, runSeed + 31, st.colorMode, colorState);
    const rgb: Rgb = st.paletteRgb[cIdx] ?? st.baseRgb;

    const lightSide = side < 0 ? 0.14 : -0.1;
    const endX = x + dy * len + dx * forward;
    const endY = y - dx * len + dy * forward;
    const midX = x + dy * len * 0.52 + dx * (forward * 0.35 + bend);
    const midY = y - dx * len * 0.52 + dy * (forward * 0.35 + bend);

    const sr = Math.min(
      3.2,
      Math.max(1.3, (1.2 + st.subRadius * 0.09) * (0.5 + st.sparkle * 0.45)),
    );
    foil.push({
      x,
      y,
      midX,
      midY,
      endX,
      endY,
      w: st.strandW * (0.85 + n1 * 0.35),
      baseRgb: rgb,
      sparkle: st.sparkle,
      shimmerWave: 0,
      phase: i * 0.48 + n2 * 6.28,
      width: st.strandW * (0.8 + n1 * 0.35),
      lightSide,
      dark: mixRgb(rgb, [14, 18, 24], Math.max(0, -lightSide)),
      n3,
      sr,
    });
  });

  return foil;
}

export function pompomFoil(
  [cx, cy]: Point2D,
  seed: number,
  st: TinselRunStyle,
  fullness: number,
): Foil[] {
  const r = st.subRadius;
  const count = Math.ceil((10 * r * fullness) / st.strandW);
  const colors = { prev: -1 };
  const offset = noise(0, seed) * Math.PI * 2;

  // Place the longest strips behind progressively shorter, overlapping tufts.
  // The golden angle keeps each layer evenly spread at any density.
  return Array.from({ length: count }, (_, i) => {
    const depth = i / count;
    const start = 7 * i;
    const lengthNoise = noise(start + 2, seed);
    const bendNoise = noise(start + 5, seed);
    const angle = offset + i * GOLDEN_ANGLE + (noise(start + 1, seed) - 0.5) * st.jitter * 0.4;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);

    const length =
      r * (1 - 0.8 * depth ** 2) * (0.92 + (lengthNoise - 0.5) * (0.14 + 0.42 * st.jitter));
    const root = length * noise(start + 3, seed) * 0.46;
    const drift = (noise(start + 4, seed) - 0.5) * r * 0.36;
    const bend = (bendNoise - 0.5) * r * (0.3 + st.jitter * 0.22);

    const index = pickIndex(i, st.paletteRgb.length, seed + 31, st.colorMode, colors);
    const rgb = st.paletteRgb[index] ?? st.baseRgb;
    const lightSide = -0.32 + depth * 0.35 - 0.16 * dy + 0.36 * (noise(start + 6, seed) - 0.5);
    const width = st.strandW * (0.56 + noise(start + 7, seed) * 0.63);

    return {
      x: cx + dx * root - dy * drift,
      y: cy + dy * root + dx * drift,
      midX: cx + dx * length * 0.63 - dy * bend,
      midY: cy + dy * length * 0.63 + dx * bend,
      endX: cx + dx * length,
      endY: cy + dy * length,
      w: width,
      width,
      baseRgb: rgb,
      lightSide,
      dark: mixRgb(rgb, [14, 18, 24], Math.max(0, -lightSide)),
      sparkle: st.sparkle,
      shimmerWave: 0,
      phase: i * 0.48 + lengthNoise * Math.PI * 2,
      n3: bendNoise,
      sr: Math.min(3.2, 1 + r * 0.075),
    };
  });
}

export function drawFoil({ ctx, seconds, tinselReflections }: RenderContext, foil: Foil[]): void {
  for (const strand of foil) {
    const { n3, phase, sparkle } = strand;
    const wave = 0.5 + 0.5 * Math.sin(seconds * (2 + n3 * 2.5) + phase);
    const glint = wave ** TINSEL_SPECULAR_SHIMMER_EXP * sparkle * 0.72;
    const boost = Math.min(0.85, strand.lightSide + glint);

    ctx.strokeStyle = boost > 0.02 ? mixRgb(strand.baseRgb, [255, 253, 244], boost) : strand.dark;
    ctx.lineWidth = strand.width;
    ctx.beginPath();
    ctx.moveTo(strand.x, strand.y);
    ctx.quadraticCurveTo(strand.midX, strand.midY, strand.endX, strand.endY);
    ctx.stroke();

    if (sparkle <= 0) continue;

    strand.shimmerWave = wave;
    tinselReflections.push(strand);

    if (wave > 0.96 && n3 > 1 - sparkle * 0.22) {
      const alpha = Math.min(0.72, (wave - 0.96) * 20 * (0.35 + sparkle * 0.65));
      drawTinselGlintStar(ctx, strand.endX, strand.endY, strand.sr, alpha, "#ffffff", 0.8);
    }
  }
}
