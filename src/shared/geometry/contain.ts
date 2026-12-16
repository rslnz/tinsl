import {
  type Box,
  bounds,
  closedPath,
  H,
  type Placement,
  type Project,
  pathOf,
  W,
} from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { standaloneFrame } from "../widget/standalone-frame.js";
import { mapHandles } from "./bezier.js";
import type { Video } from "./obs-geometry.js";
import { rotateTo, shapeExtent } from "./transform-path.js";

function shiftItem(item: Placement, dx: number, dy: number): Placement {
  if (!dx && !dy) return item;
  return {
    ...item,
    points: item.points?.map(([x, y]): Point2D => [x + dx, y + dy]),
  };
}

function resolveAxis(
  pos: number,
  len: number,
  total: number,
  padStart: number,
  padEnd: number,
  shiftedStart: number,
  shiftedEnd: number,
) {
  if (!padStart && !padEnd) return { origin: pos, scale: 1, span: len };

  const minSpan = Math.min(len, total * 0.05);

  if (padStart > 0 && padEnd === 0) {
    const excess = shiftedEnd;
    if (!excess) return { origin: pos + padStart, scale: 1, span: len };
    const span = Math.max(minSpan, len - excess);
    return { origin: pos + padStart, scale: len > 0 ? span / len : 1, span };
  }

  if (padEnd > 0 && padStart === 0) {
    const excess = shiftedStart;
    if (!excess) return { origin: pos - padEnd, scale: 1, span: len };
    const span = Math.max(minSpan, len - excess);
    return { origin: pos - padEnd + excess, scale: len > 0 ? span / len : 1, span };
  }

  const span = Math.max(minSpan, len - padStart - padEnd);
  const origin = Math.max(0, Math.min(total - span, pos + padStart));
  return { origin, scale: len > 0 ? span / len : 1, span };
}

function axisShift(start: number, end: number, scale: number) {
  if (start > 0 && end === 0) return start * scale;
  if (end > 0 && start === 0) return -end * scale;
  return 0;
}

function boxOverflow(
  item: Placement,
  styles: Project["styles"],
  size: Video,
  box: Box,
): [number, number, number, number] {
  const { pads, trim } = standaloneFrame(size, [item], styles, false, true);
  if (!trim) return [0, 0, 0, 0];

  const [tx, ty, tw, th] = trim.box;
  const visLeft = tx - pads[3];
  const visTop = ty - pads[0];
  const visRight = tx + tw + pads[1];
  const visBottom = ty + th + pads[2];

  const bLeft = (box[0] / W) * size.width;
  const bTop = (box[1] / H) * size.height;
  const bRight = ((box[0] + box[2]) / W) * size.width;
  const bBottom = ((box[1] + box[3]) / H) * size.height;

  return [
    Math.max(0, bTop - visTop),
    Math.max(0, visRight - bRight),
    Math.max(0, visBottom - bBottom),
    Math.max(0, bLeft - visLeft),
  ];
}

export function containItemInBox(
  item: Placement,
  styles: Project["styles"],
  size: Video,
  box: Box,
): Partial<Placement> | undefined {
  const { points } = item;
  if (!points?.length || item.hidden) return;

  const pads = boxOverflow(item, styles, size, box);
  if (!pads.some(Boolean)) return;

  const [top, right, bottom, left] = pads;
  const toX = W / size.width;
  const toY = H / size.height;
  const tryDx = axisShift(left, right, toX);
  const tryDy = axisShift(top, bottom, toY);
  const shiftedPads =
    tryDx || tryDy ? boxOverflow(shiftItem(item, tryDx, tryDy), styles, size, box) : pads;

  const [bx, by, bw, bh] = bounds(shapeExtent(points, item.curves, item.closed));
  const x = resolveAxis(
    bx - box[0],
    bw,
    box[2],
    left * toX,
    right * toX,
    shiftedPads[3] * toX,
    shiftedPads[1] * toX,
  );
  const y = resolveAxis(
    by - box[1],
    bh,
    box[3],
    top * toY,
    bottom * toY,
    shiftedPads[0] * toY,
    shiftedPads[2] * toY,
  );

  let sx = x.scale;
  let sy = y.scale;
  let tx = box[0] + x.origin;
  let ty = box[1] + y.origin;

  if (sx < 1 || sy < 1) {
    const uniform = Math.min(sx, sy);
    sx = uniform;
    sy = uniform;
    tx = box[0] + x.origin + (x.span - bw * uniform) / 2;
    ty = box[1] + y.origin + (y.span - bh * uniform) / 2;
  }

  return {
    points: points.map(([px, py]): Point2D => [tx + (px - bx) * sx, ty + (py - by) * sy]),
    curves: mapHandles(item.curves, ([hx, hy]) => [hx * sx, hy * sy]),
    rotationBase: undefined,
  };
}

export function containProjectItems(project: Project, size: Video): Project {
  let changed = false;
  const items = project.items.map((item) => {
    if (!item.contain) return item;
    const base = item.points?.length
      ? item
      : { ...item, points: pathOf(item), closed: closedPath(item) };
    const patch = containItemInBox(base, project.styles, size, item.target.box);
    if (!patch) return item;
    changed = true;
    return { ...base, ...patch };
  });

  return changed ? { ...project, items } : project;
}

export function containItem(
  item: Placement,
  styles: Project["styles"],
  size: Video,
): Partial<Placement> | undefined {
  const { points } = item;
  if (!points?.length || item.hidden) return;

  const { pads } = standaloneFrame(size, [item], styles, false, false);
  if (!pads.some(Boolean)) return;

  const [top, right, bottom, left] = pads;
  const toX = W / size.width;
  const toY = H / size.height;

  const tryDx = axisShift(left, right, toX);
  const tryDy = axisShift(top, bottom, toY);
  const shiftedPads =
    tryDx || tryDy
      ? standaloneFrame(size, [shiftItem(item, tryDx, tryDy)], styles, false, false).pads
      : pads;

  const [bx, by, bw, bh] = bounds(shapeExtent(points, item.curves, item.closed));
  const x = resolveAxis(
    bx,
    bw,
    W,
    left * toX,
    right * toX,
    shiftedPads[3] * toX,
    shiftedPads[1] * toX,
  );
  const y = resolveAxis(
    by,
    bh,
    H,
    top * toY,
    bottom * toY,
    shiftedPads[0] * toY,
    shiftedPads[2] * toY,
  );

  let sx = x.scale;
  let sy = y.scale;
  let tx = x.origin;
  let ty = y.origin;

  if (sx < 1 || sy < 1) {
    const uniform = Math.min(sx, sy);
    sx = uniform;
    sy = uniform;
    tx = x.origin + (x.span - bw * uniform) / 2;
    ty = y.origin + (y.span - bh * uniform) / 2;
  }

  const nextPoints: Point2D[] = points.map(([px, py]) => [
    tx + (px - bx) * sx,
    ty + (py - by) * sy,
  ]);
  const nextCurves = mapHandles(item.curves, ([hx, hy]) => [hx * sx, hy * sy]);

  return {
    points: nextPoints,
    curves: nextCurves,
    rotationBase: undefined,
  };
}

export function fitsInBox(
  item: Placement,
  styles: Project["styles"],
  size: Video,
  box: Box,
): boolean {
  if (!item.points?.length || item.hidden) return true;
  return !boxOverflow(item, styles, size, box).some((over) => over > 0.5);
}

export function fitsInCanvas(item: Placement, styles: Project["styles"], size: Video): boolean {
  if (!item.points?.length || item.hidden) return true;
  return !standaloneFrame(size, [item], styles, false, false).pads.some(Boolean);
}

function shiftToFit(
  item: Placement,
  styles: Project["styles"],
  size: Video,
  box?: Box,
): Point2D[] | null {
  const pads = box
    ? boxOverflow(item, styles, size, box)
    : standaloneFrame(size, [item], styles, false, false).pads;
  if (!pads.some((over) => over > (box ? 0.5 : 0))) return item.points ?? null;

  const [top, right, bottom, left] = pads;
  const dx = axisShift(left, right, W / size.width);
  const dy = axisShift(top, bottom, H / size.height);
  if (!dx && !dy) return null;

  const shifted = shiftItem(item, dx, dy);
  const fits = box ? fitsInBox(shifted, styles, size, box) : fitsInCanvas(shifted, styles, size);
  if (!fits) return null;

  return shifted.points ?? null;
}

export function rotateContained(
  item: Placement,
  styles: Project["styles"],
  size: Video,
  target: number,
  box?: Box,
) {
  const evaluate = (angle: number) => {
    const next = rotateTo(item, size, angle);
    const shifted = shiftToFit({ ...item, ...next }, styles, size, box);
    return { patch: shifted ? { ...next, points: shifted } : next, fits: shifted !== null };
  };

  const start = item.rotation ?? 0;
  const alreadyFits = box ? fitsInBox(item, styles, size, box) : fitsInCanvas(item, styles, size);
  if (!alreadyFits) return rotateTo(item, size, target);

  return clampDelta(
    target - start,
    0,
    true,
    (da) => evaluate(Math.round(start + da)),
    (result) => result.fits,
  ).patch;
}

function searchFactor(ok: (t: number) => boolean): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }

  return lo;
}

export function clampDelta<T>(
  dx: number,
  dy: number,
  coupled: boolean,
  evaluate: (dx: number, dy: number) => T,
  valid: (result: T) => boolean,
): T {
  const full = evaluate(dx, dy);
  if (valid(full)) return full;

  if (coupled) {
    const t = searchFactor((k) => valid(evaluate(dx * k, dy * k)));
    return evaluate(dx * t, dy * t);
  }

  let cx = dx;
  let cy = dy;

  if (dx && !valid(evaluate(cx, 0))) {
    cx = dx * searchFactor((k) => valid(evaluate(dx * k, 0)));
  }

  if (dy && !valid(evaluate(cx, cy))) {
    cy = dy * searchFactor((k) => valid(evaluate(cx, dy * k)));
  }

  return evaluate(cx, cy);
}

export function containProject(project: Project, size: Video): Project {
  let changed = false;
  const items = project.items.map((item) => {
    const patch = containItem(item, project.styles, size);
    if (!patch) return item;
    changed = true;
    return { ...item, ...patch };
  });

  return changed ? { ...project, items } : project;
}
