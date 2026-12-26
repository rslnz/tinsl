import * as v from "valibot";
import { bounded, hexColor, isRecord, validPatch } from "./guards.js";

export const MAX_BEAM_ANGLE = 360;

const motions = ["pulse", "flicker"] as const;
const percent = bounded(0, 100);
const lighting = v.object({
  color: hexColor,
  intensity: percent,
  angle: bounded(0, 359),
  beamAngle: bounded(5, MAX_BEAM_ANGLE),
  softness: percent,
  distance: bounded(1, 1000),
  spread: bounded(-100, 100),
  tilt: bounded(-180, 180),
  side: v.picklist(["inside", "outside"]),
  motion: v.picklist(["off", ...motions]),
  savedMotion: v.optional(v.picklist(motions)),
  speed: percent,
  depth: percent,
});

export type Lighting = v.InferOutput<typeof lighting>;

export function defaultLighting(): Lighting {
  return {
    color: "#ffb36b",
    intensity: 40,
    angle: 0,
    beamAngle: MAX_BEAM_ANGLE,
    softness: 70,
    distance: 150,
    spread: 0,
    tilt: 0,
    side: "outside",
    motion: "off",
    speed: 50,
    depth: 50,
  };
}

export function localTilt(tilt: number): number {
  return Math.abs(tilt) <= 90 ? tilt : Math.sign(tilt) * (180 - Math.abs(tilt));
}

export function isLightingPatch(value: unknown): value is Partial<Lighting> {
  return validPatch(value, lighting.entries, true);
}

const required = Object.keys(defaultLighting());

export function isLighting(value: unknown): value is Lighting {
  return (
    isRecord(value) && required.every((key) => Object.hasOwn(value, key)) && v.is(lighting, value)
  );
}
