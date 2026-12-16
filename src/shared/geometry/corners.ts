import type { Point2D } from "../widget/schema.js";

export type Corners = Record<number, number>;

export function canRound(index: number, count: number, closed: boolean) {
  return count >= 3 && index >= 0 && index < count && (closed || (index > 0 && index < count - 1));
}

export function setCorners(
  current: Corners | undefined,
  indices: number[],
  amount?: number,
): Corners | undefined {
  const next = { ...current };
  for (const index of indices) {
    if (amount === undefined) delete next[index];
    else next[index] = amount;
  }

  return Object.keys(next).length ? next : undefined;
}

function difference(longer: Point2D[], shorter: Point2D[]) {
  return longer.findIndex(([x, y], i) => shorter[i]?.[0] !== x || shorter[i]?.[1] !== y);
}

interface Topology {
  closed?: boolean;
  rounding?: number;
  seam?: boolean;
}

function insertedAmount(
  values: Corners,
  at: number,
  count: number,
  { closed, rounding = 0 }: Topology,
) {
  const prev = values[at - 1] ?? rounding;
  const next = at === count && !closed ? prev : (values[at % count] ?? rounding);
  return Math.round((prev + next) / 2);
}

function shiftOverrides(values: Corners, at: number, shift: number) {
  const result: Corners = {};
  for (const [key, value] of Object.entries(values)) {
    const index = Number(key);
    if (shift < 0 && index === at) continue;
    result[index < at ? index : index + shift] = value;
  }

  return result;
}

// A split seam has two coincident endpoints. The original first corner owns its rounding.
export function remapCorners(
  values: Corners | undefined,
  before: Point2D[],
  after: Point2D[],
  topology: Topology = {},
): Corners | undefined {
  if (!values || before.length === after.length) return values;
  const shift = after.length - before.length;
  const at = topology.seam
    ? Math.min(before.length, after.length)
    : shift > 0
      ? difference(after, before)
      : difference(before, after);
  const result = shiftOverrides(values, at, shift);

  if (shift > 0 && !topology.seam) {
    const amount = insertedAmount(values, at, before.length, topology);
    if (amount !== (topology.rounding ?? 0)) result[at] = amount;
  }

  return Object.keys(result).length ? result : undefined;
}
