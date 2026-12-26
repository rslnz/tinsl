import * as v from "valibot";
import type { Point2D } from "./schema.js";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// v.object also accepts arrays with matching properties. Keep validation
// on the original record so reading never discards unrecognized fields.
export function record<const Entries extends v.ObjectEntries>(entries: Entries) {
  const schema = v.object(entries);
  return v.custom<v.InferOutput<typeof schema>>((value) => isRecord(value) && v.is(schema, value));
}

export function inRange(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && value >= min && value <= max;
}

export function isTuple(value: unknown, length: number): boolean {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

// A contour can have thousands of vertices. Check in place without creating
// another array or a validation result for every coordinate.
export function pointList(min: number) {
  return v.custom<Point2D[]>(
    (value) => Array.isArray(value) && value.length >= min && value.every((p) => isTuple(p, 2)),
  );
}

export function isHexColor(value: unknown): boolean {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export const hexColor = v.custom<string>(isHexColor);
export const finiteNumber = v.custom<number>(Number.isFinite);

export const positiveNumber = v.custom<number>(
  (value) => typeof value === "number" && Number.isFinite(value) && value > 0,
);

export function bounded(min: number, max: number) {
  return v.pipe(v.number(), v.minValue(min), v.maxValue(max));
}

// A missing patch entry inherits its base. An explicit undefined must still
// satisfy the base field's own schema.
export function validPatch(value: unknown, fields: v.ObjectEntries, allowExtra: boolean) {
  if (!isRecord(value)) return false;
  for (const key of Object.keys(value)) {
    const schema = Object.hasOwn(fields, key) ? fields[key] : undefined;
    if (schema ? !v.is(schema, value[key]) : !allowExtra) return false;
  }

  return true;
}
