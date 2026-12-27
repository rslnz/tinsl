import type { EffectParams } from "../../shared/index.js";
import { noise, num } from "../math.js";

const WAVE_PHASE_STRAND_STEP = 0.7;
const WAVE_PHASE_SPATIAL_PX = 30;
const BLINK_SHARPNESS_EXP = 2.2; // Non-linear curve from soft sine to hard square pulse
const BLINK_MAX_SHARPNESS = 24;

type Pulse = (phase: number) => number;
export type Blink = (
  strand: number,
  wavePhase?: number,
  bulb?: number,
  fringe?: boolean,
  x?: number,
  y?: number,
) => number;

function pulseFor(layer: EffectParams, seconds: number): Pulse {
  const frequency = num(layer.cycles, 22, 1, 60) / 60;
  const depth = num(layer.depth, 56, 0, 100) / 100;
  const smooth = num(layer.blinkSmooth, 75, 0, 100) / 100;
  const duty = num(layer.blinkDuty, 50, 10, 90) / 100;

  const th = Math.cos(Math.PI * duty);
  const omega = seconds * frequency * 2 * Math.PI;
  const k = 1 + (1 - smooth) ** BLINK_SHARPNESS_EXP * BLINK_MAX_SHARPNESS;
  const peak = Math.tanh(k);

  return (phase) => {
    const shifted = Math.cos(omega + phase) - th;
    if (smooth <= 0.01) return shifted >= 0 ? 1 : 1 - depth;

    const norm = shifted >= 0 ? shifted / Math.max(0.05, 1 - th) : shifted / Math.max(0.05, 1 + th);
    const wave = smooth >= 0.99 ? 0.5 + 0.5 * norm : 0.5 + (0.5 * Math.tanh(norm * k)) / peak;
    return 1 - depth * (1 - wave);
  };
}

function waveFor(layer: EffectParams, pulse: Pulse): Blink {
  const rad = (num(layer.blinkAngle, 0, -360, 360) * Math.PI) / 180;
  const dx = Math.cos(rad),
    dy = Math.sin(rad);

  return (strand, phase, _bulb, fringe, x, y) => {
    if (phase !== undefined && (!fringe || layer.waveOrigin === "zone"))
      return pulse(layer.blinkDir === "left" ? phase : -phase);
    if (fringe && x !== undefined && y !== undefined)
      return pulse(-((x * dx + y * dy) / WAVE_PHASE_SPATIAL_PX));

    const offset = strand * WAVE_PHASE_STRAND_STEP;
    return pulse(layer.blinkDir === "left" ? offset : -offset);
  };
}

export function blinkFor(layer: EffectParams, seconds: number, seed: number): Blink {
  const mode = layer.blinkMode ?? "off";
  if (mode === "off") return () => 1;

  const pulse = pulseFor(layer, seconds);

  if (mode === "wave") return waveFor(layer, pulse);
  if (mode !== "breathe" && mode !== "alternate") {
    return (strand, _, bulb = 0, fringe) => {
      const index = fringe && layer.blinkTarget !== "strand" ? strand * 31 + bulb : strand;
      return pulse(noise(index, seed) * Math.PI * 2);
    };
  }

  const even = pulse(0);
  if (mode === "breathe") return () => even;
  const odd = pulse(Math.PI);
  return (strand, _, bulb = 0, fringe) => {
    const index = fringe && layer.blinkTarget === "bulb" ? strand + bulb : strand;
    return index % 2 ? odd : even;
  };
}
