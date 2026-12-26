import * as v from "valibot";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function inRange(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && value >= min && value <= max;
}

export function isTuple(value: unknown, length: number): boolean {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

export function isHexColor(value: unknown): boolean {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export const hexColor = v.custom<string>(isHexColor);
export const finiteNumber = v.custom<number>(Number.isFinite);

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
