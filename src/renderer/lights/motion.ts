import type { EffectParams } from "../../shared/index.js";
import { noise, num } from "../math.js";

const LEGACY_WAVE_ANGLES: Record<string, number> = {
  left: 180,
  down: 90,
  up: 270,
  diag: 45,
};

const BLINK_MODE_MAP: Record<string, string> = {
  chase: "wave",
  strobe: "wave",
  sync: "breathe",
  sparkle: "random",
};

// Blink wave & wire visual tuning constants
const WAVE_PHASE_STRAND_STEP = 0.7; // Radians per strand along a wave
const WAVE_PHASE_SPATIAL_PX = 30; // Pixels per radian for angled curtain waves
const BLINK_SHARPNESS_EXP = 2.2; // Non-linear curve from soft sine to hard square pulse
const BLINK_MAX_SHARPNESS = 24;

function evalBlinkWave(cosVal: number, th: number, smooth: number): number {
  const shifted = cosVal - th;
  if (smooth <= 0.01) return shifted >= 0 ? 1 : 0;

  const norm = shifted >= 0 ? shifted / Math.max(0.05, 1 - th) : shifted / Math.max(0.05, 1 + th);
  if (smooth >= 0.99) return 0.5 + 0.5 * norm;

  const k = 1 + (1 - smooth) ** BLINK_SHARPNESS_EXP * BLINK_MAX_SHARPNESS;

  return 0.5 + (0.5 * Math.tanh(norm * k)) / Math.tanh(k);
}

function resolveWavePhase(
  layer: EffectParams,
  strandIdx: number,
  bulbIdx: number,
  hasFringe: boolean,
  px: number | null,
  py: number | null,
  wavePhase?: number,
): number {
  if (wavePhase !== undefined && (!hasFringe || layer.waveOrigin === "zone"))
    return directional(layer, wavePhase);
  const dir = layer.blinkDir || "right";

  if (!hasFringe) {
    return dir === "left"
      ? strandIdx * WAVE_PHASE_STRAND_STEP
      : -strandIdx * WAVE_PHASE_STRAND_STEP;
  }

  if (px !== null && py !== null) {
    const deg = Number.isFinite(layer.blinkAngle)
      ? (layer.blinkAngle as number)
      : (LEGACY_WAVE_ANGLES[dir] ?? 0);
    const rad = (deg * Math.PI) / 180;

    return -((px * Math.cos(rad) + py * Math.sin(rad)) / WAVE_PHASE_SPATIAL_PX);
  }

  const phaseByDir: Record<string, number> = {
    left: strandIdx * 0.7,
    down: -bulbIdx * 0.9,
    up: bulbIdx * 0.9,
    diag: -(strandIdx + bulbIdx) * 0.7,
  };

  return phaseByDir[dir] ?? -strandIdx * 0.7;
}

export function blinkAlpha(
  layer: EffectParams,
  seconds: number,
  strandIdx: number,
  seed: number,
  bulbIdx = 0,
  hasFringe = false,
  px: number | null = null,
  py: number | null = null,
  wavePhase?: number,
): number {
  const rawMode = layer.blinkMode || "off";
  if (rawMode === "off") return 1;

  const mode = BLINK_MODE_MAP[rawMode] ?? rawMode;
  const frequency = num(layer.cycles, 22, 1, 60) / 60;
  const depth = num(layer.depth, 56, 0, 100) / 100;

  const smooth = rawMode === "strobe" ? 0 : num(layer.blinkSmooth, 75, 0, 100) / 100;
  const duty =
    rawMode === "sparkle" || rawMode === "chase" ? 0.2 : num(layer.blinkDuty, 50, 10, 90) / 100;

  const th = Math.cos(Math.PI * duty);
  const omega = seconds * frequency * 2 * Math.PI;

  let phase = 0;

  if (mode === "wave") {
    phase = resolveWavePhase(layer, strandIdx, bulbIdx, hasFringe, px, py, wavePhase);
  } else if (mode === "alternate") {
    const idx = hasFringe && layer.blinkTarget === "bulb" ? strandIdx + bulbIdx : strandIdx;
    phase = Math.PI * (idx % 2);
  } else if (mode !== "breathe") {
    const idx = hasFringe && layer.blinkTarget !== "strand" ? strandIdx * 31 + bulbIdx : strandIdx;
    phase = noise(idx, seed) * Math.PI * 2;
  }

  return 1 - depth * (1 - evalBlinkWave(Math.cos(omega + phase), th, smooth));
}

function directional(layer: EffectParams, value: number) {
  return layer.blinkDir === "left" ? value : -value;
}
