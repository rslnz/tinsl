import { kinds, type Project, type Source, sides } from "./scene.js";
import { isRecord } from "./widget-schema.js";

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
          (h.smooth === undefined || typeof h.smooth === "boolean") &&
          (h.linked === undefined || typeof h.linked === "boolean") &&
          [h.incoming, h.outgoing, h.inactive].every((v) => v === undefined || coordinates(v, 2)),
      ))
  );
}

function positive(n: unknown) {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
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

function validZones(value: unknown) {
  if (value === undefined) return true;
  if (
    !isRecord(value) ||
    !isRecord(value.size) ||
    !positive(value.size.width) ||
    !positive(value.size.height)
  )
    return false;
  return (
    positive(value.reference) &&
    (value.percent === undefined || typeof value.percent === "boolean") &&
    Array.isArray(value.items) &&
    value.items.every(
      (z) => isRecord(z) && (z.start === 0 || positive(z.start)) && positive(z.length),
    )
  );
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
      (typeof value.aspect === "number" && Number.isFinite(value.aspect) && value.aspect > 0)) &&
    (value.ranges === undefined ||
      (Array.isArray(value.ranges) &&
        value.ranges.every(
          (pair) =>
            Array.isArray(pair) &&
            coordinates(pair, 2) &&
            pair.every((n: number) => n >= 0 && n <= 1) &&
            pair[0] !== pair[1],
        )))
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
    (value.savedPath === undefined ||
      (Array.isArray(value.savedPath) &&
        value.savedPath.every((point) => coordinates(point, 2)))) &&
    (value.layerAnchor === undefined || typeof value.layerAnchor === "string") &&
    (value.contain === undefined || typeof value.contain === "boolean") &&
    (value.missingScene === undefined || typeof value.missingScene === "string") &&
    (value.suspended === undefined || typeof value.suspended === "boolean") &&
    Number.isSafeInteger(value.scene) &&
    Number.isFinite(value.level) &&
    Number.isFinite(value.offset)
  );
}

function validPlacementStyle(value: Record<string, unknown>, styles: Record<string, unknown>) {
  if (typeof value.style !== "string") return false;
  if (value.style === "") return typeof value.contour === "string" && value.contour.length > 0;

  return Object.hasOwn(styles, value.style);
}

function validPlacement(value: unknown, styles: Record<string, unknown>): boolean {
  if (!isRecord(value) || typeof value.id !== "string") return false;

  if (!validPlacementStyle(value, styles) || !isSource(value.target)) return false;

  if (!validFields(value) || !validContour(value)) return false;

  if (value.edge !== "Around" && !sides.some((side) => side === value.edge)) return false;

  if (
    value.insets !== undefined &&
    (!isRecord(value.insets) || !Object.values(value.insets).every(Number.isFinite))
  )
    return false;

  return (
    value.points === undefined ||
    (Array.isArray(value.points) && value.points.every((point) => coordinates(point, 2)))
  );
}

function validEffect(value: unknown): boolean {
  if (!isRecord(value)) return false;

  for (const key of ["colors", "assets", "bulbShapes", "poolOrder"]) {
    const list = value[key];

    if (
      list !== undefined &&
      (!Array.isArray(list) || !list.every((item) => typeof item === "string"))
    )
      return false;
  }

  return true;
}

function validStyle(value: unknown): boolean {
  if (!isRecord(value) || typeof value.kind !== "string" || !Object.hasOwn(kinds, value.kind))
    return false;

  if (!isRecord(value.effect) || !validEffect(value.effect) || !validEffect(value.weather))
    return false;

  if (!validDividers(value.dividers) || !validZones(value.zones)) return false;
  const overrides = value.effect.segmentOverrides;

  return (
    overrides === undefined || (isRecord(overrides) && Object.values(overrides).every(validEffect))
  );
}

export function isSceneProject(value: unknown): value is Project {
  if (!isRecord(value) || !Array.isArray(value.items)) return false;

  const { styles } = value;
  if (!isRecord(styles) || !Object.values(styles).every(validStyle)) return false;

  return value.items.every((item) => validPlacement(item, styles));
}
