import { supportsDecorations } from "../decoration-format.js";
import { isPointShape } from "../geometry/point-shape.js";
import { MAX_CUTOUTS } from "../widget/cutouts.js";
import { isRecord, validDecoration, validLightOptions, validParticles } from "../widget/schema.js";
import { kinds, type Project, type Source, sides } from "./scene.js";

function coordinates(value: unknown, length: number): boolean {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

function isSource(value: unknown): value is Source {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    coordinates(value.box, 4) &&
    Number.isFinite(value.z) &&
    (value.uid === undefined || typeof value.uid === "string") &&
    (value.input === undefined || typeof value.input === "string")
  );
}

function validCorners(value: unknown) {
  return (
    value === undefined ||
    (isRecord(value) &&
      Object.entries(value).every(
        ([key, n]) => /^\d+$/.test(key) && typeof n === "number" && n >= 0 && n <= 100,
      ))
  );
}

function validCurves(value: unknown) {
  return (
    value === undefined ||
    (isRecord(value) &&
      Object.entries(value).every(
        ([key, h]) =>
          /^\d+$/.test(key) &&
          isRecord(h) &&
          (h.tension === undefined || Number.isFinite(h.tension)) &&
          (h.smooth === undefined || typeof h.smooth === "boolean") &&
          (h.linked === undefined || typeof h.linked === "boolean") &&
          [h.incoming, h.outgoing].every((v) => v === undefined || coordinates(v, 2)),
      ))
  );
}

function validDividers(value: unknown) {
  if (value === undefined) return true;
  if (!isRecord(value) || typeof value.closed !== "boolean" || !Array.isArray(value.cuts))
    return false;
  const flags = [value.percent, value.splitSeam, value.pinnedStart];
  if (flags.some((flag) => flag !== undefined && typeof flag !== "boolean")) return false;
  if (
    value.pins !== undefined &&
    (!Array.isArray(value.pins) ||
      value.pins.length !== value.cuts.length ||
      !value.pins.every(Number.isInteger))
  )
    return false;
  return orderedCuts(value.cuts, value.closed);
}

function orderedCuts(cuts: number[], closed: boolean) {
  if (cuts.length < (closed ? 2 : 1) || new Set(cuts).size !== cuts.length) return false;
  const origin = closed ? (cuts[0] ?? 0) : 0;
  let previous = -1;
  for (const n of cuts) {
    if (!Number.isFinite(n) || n < 0 || n >= 1 || (!closed && !n)) return false;
    const offset = n - origin + Number(n < origin);
    if (offset <= previous) return false;
    previous = offset;
  }

  return true;
}

function validTransform({ rotation, rotationBase: base, lockRatio }: Record<string, unknown>) {
  if (rotation !== undefined && !Number.isFinite(rotation)) return false;
  if (lockRatio !== undefined && typeof lockRatio !== "boolean") return false;
  return (
    base === undefined ||
    (isRecord(base) &&
      Number.isFinite(base.angle) &&
      validCurves(base.curves) &&
      Array.isArray(base.points) &&
      base.points.length >= 2 &&
      base.points.every((p) => coordinates(p, 2)))
  );
}

function validContour(value: Record<string, unknown>) {
  return (
    validTransform(value) &&
    validCurves(value.curves) &&
    validCorners(value.corners) &&
    (value.contour === undefined || typeof value.contour === "string") &&
    (value.rounding === undefined ||
      (typeof value.rounding === "number" && value.rounding >= 0 && value.rounding <= 100)) &&
    (value.aspect === undefined ||
      (typeof value.aspect === "number" && Number.isFinite(value.aspect) && value.aspect > 0))
  );
}

function validFields(value: Record<string, unknown>): boolean {
  return (
    (value.name === undefined || typeof value.name === "string") &&
    (value.joinAnchor === undefined ||
      value.joinAnchor === "start" ||
      value.joinAnchor === "end") &&
    (value.closed === undefined || typeof value.closed === "boolean") &&
    (value.savedClosed === undefined || typeof value.savedClosed === "boolean") &&
    (value.layerAnchor === undefined || typeof value.layerAnchor === "string") &&
    (value.contain === undefined || typeof value.contain === "boolean") &&
    (value.missingScene === undefined || typeof value.missingScene === "string") &&
    (value.hidden === undefined || typeof value.hidden === "boolean") &&
    (value.suspended === undefined || typeof value.suspended === "boolean") &&
    Number.isSafeInteger(value.scene) &&
    Number.isFinite(value.level) &&
    Number.isFinite(value.offset)
  );
}

function validPlacementStyle(value: Record<string, unknown>, styles: Record<string, unknown>) {
  if (typeof value.style !== "string") return false;
  if (
    value.pointShape !== undefined &&
    (!isPointShape(value.pointShape) || value.points !== undefined || !value.contour)
  )
    return false;
  if (value.style === "") return typeof value.contour === "string" && value.contour.length > 0;
  if (!Object.hasOwn(styles, value.style)) return false;
  const style = styles[value.style];
  if (
    isRecord(style) &&
    style.kind === "snow" &&
    Array.isArray(value.points) &&
    value.points.length < 3
  )
    return false;
  return (
    !value.pointShape || (isRecord(style) && style.kind !== "snow" && style.kind !== "textures")
  );
}

function validCutouts(value: unknown) {
  if (value === undefined) return true;
  if (!Array.isArray(value) || value.length > MAX_CUTOUTS) return false;
  const seen = new Set<string>();
  return value.every((c) => {
    if (!isRecord(c) || typeof c.id !== "string" || !c.id || seen.has(c.id)) return false;
    seen.add(c.id);
    return (
      typeof c.name === "string" &&
      (c.hidden === undefined || typeof c.hidden === "boolean") &&
      typeof c.softness === "number" &&
      c.softness >= 0 &&
      c.softness <= 100 &&
      validContour(c) &&
      Array.isArray(c.points) &&
      c.points.length >= 3 &&
      c.points.every((p) => coordinates(p, 2))
    );
  });
}

function validPlacement(value: unknown, styles: Record<string, unknown>): boolean {
  if (!isRecord(value) || typeof value.id !== "string") return false;

  if (!validPlacementStyle(value, styles) || !isSource(value.target)) return false;

  if (!validFields(value) || !validContour(value) || !validCutouts(value.cutouts)) return false;

  if (value.edge !== "Around" && !sides.some((side) => side === value.edge)) return false;

  if (
    value.insets !== undefined &&
    (!isRecord(value.insets) || !Object.values(value.insets).every(Number.isFinite))
  )
    return false;

  return (
    value.points === undefined ||
    (Array.isArray(value.points) &&
      value.points.length >= 2 &&
      value.points.every((point) => coordinates(point, 2)))
  );
}

function validPools(value: Record<string, unknown>): boolean {
  for (const key of ["colors", "assets", "bulbShapes", "flakeShapes", "poolOrder", "mixed"]) {
    const list = value[key];

    if (
      list !== undefined &&
      (!Array.isArray(list) || !list.every((item) => typeof item === "string"))
    )
      return false;
  }

  return true;
}

function validEffect(value: unknown): boolean {
  if (!isRecord(value) || !validLightOptions(value) || !validPools(value)) return false;
  for (const key of [
    "wireColor",
    "hazeColor",
    "mountDirection",
    "fringeMix",
    "fringeAlign",
    "bulbOrientation",
    "blinkTarget",
    "waveOrigin",
    "mounting",
    "wireStyle",
    "wireShape",
    "shapeMode",
    "colorMode",
  ]) {
    if (value[key] !== undefined && typeof value[key] !== "string") return false;
  }

  for (const key of [
    "seed",
    "size",
    "spacing",
    "savedSag",
    "mountHeight",
    "mountLength",
    "strandWidth",
    "overhang",
    "fringeBulbs",
    "glow",
    "spansCount",
    "sag",
    "interval",
    "wireOpacity",
    "itemCount",
    "jitter",
    "cycles",
    "depth",
    "fullness",
    "sparkle",
    "blinkSmooth",
    "blinkDuty",
    "blinkAngle",
    "opacity",
  ]) {
    if (value[key] !== undefined && !Number.isFinite(value[key])) return false;
  }

  return value.visible === undefined || typeof value.visible === "boolean";
}

function validKind(
  kind: string,
  effect: Record<string, unknown>,
  weather: Record<string, unknown>,
): boolean {
  if (kind === "snow") return validParticles(weather);
  if (!validDecoration(effect)) return false;
  if (kind === "lights") return effect.type === "garland" && effect.kind !== "tinsel";
  return (
    effect.type === kind ||
    (kind === "tinsel" && effect.type === "garland" && effect.kind === "tinsel")
  );
}

function validStyle(value: unknown): boolean {
  if (!isRecord(value) || typeof value.kind !== "string" || !Object.hasOwn(kinds, value.kind))
    return false;

  const { effect, weather } = value;
  if (!isRecord(effect) || !isRecord(weather) || !validEffect(effect) || !validEffect(weather))
    return false;
  if (typeof effect.id !== "string" || !validKind(value.kind, effect, weather)) return false;
  if (!validDividers(value.dividers)) return false;
  const overrides = effect.segmentOverrides;

  return (
    overrides === undefined || (isRecord(overrides) && Object.values(overrides).every(validEffect))
  );
}

export function isSceneProject(value: unknown): value is Project {
  if (!isRecord(value) || !supportsDecorations(value) || !Array.isArray(value.items)) return false;

  const { styles } = value;
  if (!isRecord(styles) || !Object.values(styles).every(validStyle)) return false;

  if (Object.keys(styles).some((key) => !key || Object.hasOwn(Object.prototype, key))) return false;
  const ids = new Set<string>();
  for (const item of value.items) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      !item.id ||
      ids.has(item.id) ||
      !validPlacement(item, styles)
    )
      return false;
    ids.add(item.id);
  }

  return true;
}
