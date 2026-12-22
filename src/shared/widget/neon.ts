export const MAX_NEON_LINES = 16;

const motions = ["segment", "pulse", "flow", "chase", "flicker", "ignition"] as const;
type Motion = (typeof motions)[number];

export interface Neon {
  gap: number;
  phase: number;
  colorShift: number;
  reverse?: boolean;
  start?: number;
  lineColors?: string[];
  colorMode: "single" | "sections" | "gradient";
  color: string;
  colors: string[];
  sectionLength: number;
  transition: number;
  width: number;
  glow: number;
  brightness: number;
  strips: number;
  segmentLength?: number;
  motion: Motion | "off";
  savedMotion?: Motion;
  duration: number;
  frequency: number;
  depth: number;
}

const sectionFields = [
  "width",
  "glow",
  "brightness",
  "color",
  "colors",
  "lineColors",
  "colorMode",
  "sectionLength",
  "transition",
  "colorShift",
] as const;
export type NeonSection = Partial<Pick<Neon, (typeof sectionFields)[number]>>;

export function neonSection(value: Neon): NeonSection {
  return Object.fromEntries(
    sectionFields.filter((key) => value[key] !== undefined).map((key) => [key, value[key]]),
  );
}

export function isNeonSection(value: unknown): value is NeonSection {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => sectionFields.some((field) => key === field)) &&
    isNeon({ ...defaultNeon(), ...value })
  );
}

export function defaultNeon(): Neon {
  return {
    gap: 4,
    phase: 0,
    colorMode: "single",
    color: "#ff3e92",
    colors: ["#ff3e92", "#8e64ff", "#54d9ff", "#ffcf42"],
    sectionLength: 88,
    transition: 12,
    width: 12,
    glow: 70,
    colorShift: 25,
    brightness: 85,
    strips: 1,
    motion: "off",
    duration: 3,
    frequency: 15,
    depth: 45,
  };
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max;
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function validMotion(neon: Record<string, unknown>): boolean {
  return (
    (neon.motion === "off" || motions.some((mode) => mode === neon.motion)) &&
    (neon.savedMotion === undefined || motions.some((mode) => mode === neon.savedMotion))
  );
}

export function toggleNeonMotion(value: Neon, enabled: boolean): Partial<Neon> {
  if (enabled) return { motion: value.savedMotion ?? "pulse" };
  return { motion: "off", savedMotion: value.motion === "off" ? value.savedMotion : value.motion };
}

export function isNeon(value: unknown): value is Neon {
  if (!value || typeof value !== "object") return false;

  const neon = value as Record<string, unknown>;
  return (
    inRange(neon.gap, 0, 100) &&
    inRange(neon.phase, 0, 99) &&
    (neon.reverse === undefined || typeof neon.reverse === "boolean") &&
    (neon.start === undefined || inRange(neon.start, 0, 99)) &&
    inRange(neon.colorShift, 0, 99) &&
    (neon.lineColors === undefined ||
      (Array.isArray(neon.lineColors) &&
        neon.lineColors.length <= MAX_NEON_LINES &&
        neon.lineColors.every(isColor))) &&
    (neon.colorMode === "single" ||
      neon.colorMode === "sections" ||
      neon.colorMode === "gradient") &&
    isColor(neon.color) &&
    Array.isArray(neon.colors) &&
    neon.colors.length >= 1 &&
    neon.colors.length <= 8 &&
    neon.colors.every(isColor) &&
    inRange(neon.sectionLength, 4, 1000) &&
    inRange(neon.transition, 0, 100) &&
    inRange(neon.width, 1, 80) &&
    inRange(neon.glow, 0, 100) &&
    inRange(neon.brightness, 0, 100) &&
    inRange(neon.strips, 1, MAX_NEON_LINES) &&
    Number.isInteger(neon.strips) &&
    (neon.segmentLength === undefined || inRange(neon.segmentLength, 1, 99)) &&
    validMotion(neon) &&
    inRange(neon.duration, 0.1, 30) &&
    inRange(neon.frequency, 1, 40) &&
    inRange(neon.depth, 0, 100)
  );
}

export function neonRadius(value: Neon): number {
  if (!value.glow) return 0;
  return Math.max(1, Math.round(48 * (value.glow / 100) ** 2));
}

export function lineColor(value: Neon, index: number): string {
  return (
    value.lineColors?.[index] ??
    (index === 0 ? value.color : value.colors[index % value.colors.length]) ??
    value.color
  );
}

export function lineColors(value: Neon) {
  return Array.from({ length: value.strips }, (_, index) => lineColor(value, index));
}

export function lineOffset(value: Neon, index: number): number {
  return (index - (value.strips - 1) / 2) * (value.width + value.gap);
}

export function neonReach(value: Neon, layout = value): number {
  // The capped bisector in parallelLine() extends at most sqrt(2 / 0.75) times the offset.
  return Math.ceil(
    value.width / 2 + Math.abs(lineOffset(layout, 0)) * Math.sqrt(2 / 0.75) + neonRadius(value),
  );
}

export const DEFAULT_SEGMENT_LENGTH = 15;

export function sectionBlend(position: number, count: number, closed: boolean, transition: number) {
  const index = Math.floor(position);
  const radius = transition / 200;
  const boundary = Math.round(position);
  if (
    !radius ||
    Math.abs(position - boundary) >= radius ||
    (!closed && (boundary === 0 || boundary === count))
  ) {
    return { from: index, to: index, amount: 0 };
  }

  return {
    from: (boundary + count - 1) % count,
    to: boundary % count,
    amount: 0.5 + (position - boundary) / (2 * radius),
  };
}

export function wrapTurn(value: number): number {
  return value - Math.floor(value);
}

export function cyclicPalette(value: Neon, closed: boolean): boolean {
  return closed || value.motion === "flow" || (value.strips > 1 && value.colorShift > 0);
}

export function colorOffset(neon: Neon, index: number, sections: number): number {
  if (neon.colorMode === "single" || neon.motion === "segment") return 0;
  const cycle = wrapTurn((index * neon.colorShift) / 100);
  const repeat = neon.colorMode === "sections" ? neon.colors.length / sections : 1;
  return wrapTurn(cycle * repeat);
}

export function ignitionDistance(neon: Neon, at: number, closed: boolean): number {
  if (!closed) return neon.reverse ? 1 - at : at;
  const distance = at - (neon.start ?? 0) / 100;
  return wrapTurn(neon.reverse ? -distance : distance);
}

export function neonRate(value: Neon): number {
  if (value.motion === "off") return 0;
  return value.motion === "flicker" ? value.frequency : 1 / value.duration;
}

export function pointNeon(value: Neon): Neon {
  const allowed = (mode: Neon["motion"] | undefined) => mode === "pulse" || mode === "flicker";
  return {
    ...value,
    strips: 1,
    colorMode: "single",
    motion: allowed(value.motion) ? value.motion : "off",
    savedMotion: allowed(value.savedMotion) ? value.savedMotion : undefined,
  };
}
