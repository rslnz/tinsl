import { inRange, isHexColor, isRecord } from "./guards.js";

type LightMotion = "pulse" | "flicker";

export interface Lighting {
  color: string;
  intensity: number;
  angle: number;
  beamAngle: number;
  softness: number;
  distance: number;
  spread: number;
  tilt: number;
  side: "inside" | "outside";
  motion: "off" | LightMotion;
  savedMotion?: LightMotion;
  speed: number;
  depth: number;
}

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

function validField(key: string, value: unknown): boolean {
  switch (key) {
    case "color":
      return isHexColor(value);
    case "side":
      return value === "inside" || value === "outside";
    case "motion":
      return value === "off" || value === "pulse" || value === "flicker";
    case "savedMotion":
      return value === undefined || value === "pulse" || value === "flicker";
    case "distance":
      return inRange(value, 1, 1000);
    case "spread":
      return inRange(value, -100, 100);
    case "tilt":
      return inRange(value, -180, 180);
    case "angle":
      return inRange(value, 0, 359);
    case "beamAngle":
      return inRange(value, 5, MAX_BEAM_ANGLE);
    case "intensity":
    case "softness":
    case "speed":
    case "depth":
      return inRange(value, 0, 100);
    default:
      return true;
  }
}

export function isLightingPatch(value: unknown): value is Partial<Lighting> {
  return isRecord(value) && Object.entries(value).every(([key, field]) => validField(key, field));
}

export function isLighting(value: unknown): value is Lighting {
  return (
    isLightingPatch(value) &&
    Object.keys(defaultLighting()).every((key) => Object.hasOwn(value, key))
  );
}

export const MAX_BEAM_ANGLE = 360;
