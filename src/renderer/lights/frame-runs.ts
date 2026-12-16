import { curveLength, type Point2D } from "../../shared/index.js";
import { sampleCurve } from "../math.js";

const POSITION_EPSILON = 1e-6;

function mirrors(
  run: readonly Point2D[],
  reflected: readonly Point2D[],
  axis: 0 | 1,
  center: number,
): boolean {
  if (run.length !== reflected.length) return false;

  const crossAxis = axis === 0 ? 1 : 0;

  return run.every((point, index) => {
    const opposite = reflected[reflected.length - 1 - index];
    if (!opposite) return false;

    return (
      Math.abs(point[axis] + opposite[axis] - 2 * center) < POSITION_EPSILON &&
      Math.abs(point[crossAxis] - opposite[crossAxis]) < POSITION_EPSILON
    );
  });
}

function frameAxes(runs: readonly Point2D[][]): [boolean, boolean] {
  const [first, second, third, fourth] = runs;
  const start = first?.[0];
  const corner = second?.[0];
  const far = third?.[0];
  if (!first || !second || !third || !fourth || !start || !corner || !far) return [false, false];
  if (runs.length !== 4) return [false, false];

  const firstAxis = Math.abs(start[0] - corner[0]) > Math.abs(start[1] - corner[1]) ? 0 : 1;
  const secondAxis = firstAxis === 0 ? 1 : 0;
  const firstCenter = (start[firstAxis] + corner[firstAxis]) / 2;
  const secondCenter = (corner[secondAxis] + far[secondAxis]) / 2;

  return [
    mirrors(first, first, firstAxis, firstCenter) &&
      mirrors(third, third, firstAxis, firstCenter) &&
      mirrors(second, fourth, firstAxis, firstCenter),
    mirrors(second, second, secondAxis, secondCenter) &&
      mirrors(fourth, fourth, secondAxis, secondCenter) &&
      mirrors(first, third, secondAxis, secondCenter),
  ];
}

function symmetricBulbLayout(
  runs: readonly Point2D[][],
  length: number,
  spacing: number,
): { step: number; offset: number } | undefined {
  const [firstAxis, secondAxis] = frameAxes(runs);
  const [first, second] = runs;
  if (!first || !second || !(firstAxis || secondAxis) || length <= POSITION_EPSILON) return;

  // Two reflection axes require an even count. On the first axis, place the center of a gap.
  const multiple = firstAxis && secondAxis ? 2 : 1;
  const slots = multiple * Math.max(1, Math.round(length / (multiple * spacing)));
  const step = length / slots;

  const midpoint = firstAxis
    ? curveLength(first) / 2
    : curveLength(first) + curveLength(second) / 2;
  const offset = (midpoint + step / 2) % step;

  return { step, offset: Math.min(offset, step - offset) < POSITION_EPSILON ? 0 : offset };
}

export function garlandBulbLayout(
  length: number,
  spacing: number,
  forcedSlots: number,
  contour?: readonly Point2D[][],
): { step: number; offset: number } {
  const symmetric = contour && symmetricBulbLayout(contour, length, spacing);
  if (symmetric) return symmetric;

  const slots = forcedSlots >= 1 ? forcedSlots : Math.max(1, Math.round(length / spacing));
  const step = length / slots;

  return { step, offset: step / 2 };
}

export function frameRuns(
  curve: Point2D[],
  sideCurves: readonly Point2D[][],
  shaped: boolean,
): Point2D[][] {
  let start = 0;
  let baseDistance = 0;
  const source = sideCurves.flatMap((side, index) => (index ? side.slice(1) : side));

  const samples = shaped ? sampleCurve(source, 3) : null;

  return sideCurves.map((side, index) => {
    baseDistance += curveLength(side);

    let end = start + side.length - 1;

    if (samples) {
      end = start;

      while ((samples[end + 1]?.[4] ?? Infinity) <= baseDistance + 1e-7) end++;
    }

    if (index === sideCurves.length - 1) end = curve.length - 1;

    const run = curve.slice(start, end + 1);
    start = end;
    return run;
  });
}
