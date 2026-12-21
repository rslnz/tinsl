import {
  type Box,
  bounds,
  closedPath,
  H,
  type Placement,
  type Project,
  pathOf,
  screen,
  sourceKey,
  usesParticleInsets,
  W,
} from "../scene/scene.js";
import type { FramePads, Point2D } from "../widget/schema.js";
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

type Measure = (item: Placement) => FramePads;

function measureContour(
  group: Placement[],
  styles: Project["styles"],
  size: Video,
  box?: Box,
  signed = false,
): Measure {
  return (item) => {
    // Measure every visible effect on the same candidate path, including during a drag.
    const items =
      group.length === 1
        ? [item]
        : group.map((layer) => ({
            ...layer,
            pointShape: item.pointShape,
            points: item.points,
            curves: item.curves,
            closed: item.closed,
          }));
    const { pads, trim } = standaloneFrame(size, items, styles, false, !!box);
    if (!box) return pads;
    if (!trim) return [0, 0, 0, 0];

    const [x, y, w, h] = trim.box;
    const [left, top, width, height] = box;
    const sx = size.width / W;
    const sy = size.height / H;
    const overflow: FramePads = [
      top * sy - y + pads[0],
      x + w + pads[1] - (left + width) * sx,
      y + h + pads[2] - (top + height) * sy,
      left * sx - x + pads[3],
    ];
    return signed ? overflow : (overflow.map((pad) => Math.max(0, pad)) as FramePads);
  };
}

function fit(item: Placement, size: Video, box: Box, measure: Measure) {
  const { points } = item;
  if (!points?.length) return;
  const pads = measure(item);
  if (!pads.some((pad) => pad > 0.5)) return;

  const [top, right, bottom, left] = pads;
  const toX = W / size.width;
  const toY = H / size.height;
  const dx = axisShift(left, right, toX);
  const dy = axisShift(top, bottom, toY);
  const shifted = dx || dy ? measure(shiftItem(item, dx, dy)) : pads;

  const [bx, by, bw, bh] = bounds(shapeExtent(points, item.curves, item.closed));
  const x = resolveAxis(
    bx - box[0],
    bw,
    box[2],
    left * toX,
    right * toX,
    shifted[3] * toX,
    shifted[1] * toX,
  );
  const y = resolveAxis(
    by - box[1],
    bh,
    box[3],
    top * toY,
    bottom * toY,
    shifted[0] * toY,
    shifted[2] * toY,
  );
  const scale = Math.min(x.scale, y.scale);
  const tx = box[0] + x.origin + (x.span - bw * scale) / 2;
  const ty = box[1] + y.origin + (y.span - bh * scale) / 2;

  return {
    points: points.map(([px, py]): Point2D => [tx + (px - bx) * scale, ty + (py - by) * scale]),
    curves: mapHandles(item.curves, ([hx, hy]) => [hx * scale, hy * scale]),
    rotationBase: undefined,
  };
}

function contourKey(item: Placement) {
  return item.contour
    ? JSON.stringify([item.scene, item.missingScene, sourceKey(item.target), item.contour])
    : item;
}

function contours(project: Project, perSource: boolean) {
  const groups = new Map<string | Placement, Placement[]>();
  for (const item of project.items) {
    if (perSource && !item.contain && !item.contour) continue;
    const key = contourKey(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }

  return groups.values();
}

function fitPointGroup(
  first: Placement,
  group: Placement[],
  styles: Project["styles"],
  size: Video,
  perSource: boolean,
) {
  const original = first.pointShape;
  if (!original) return;
  const [, , w, h] = first.target.box;
  const width = (w * size.width) / W,
    height = (h * size.height) / H;
  if (width <= 0 || height <= 0) return;
  const box = perSource ? first.target.box : screen.box;
  const measure = measureContour(group, styles, size, box, true);
  const [top, right, bottom, left] = measure(first);
  const shift = (start: number, end: number) => {
    if (start > -end) return (start - end) / 2;
    return Math.min(-end, Math.max(start, 0));
  };

  const x = Math.min(100, Math.max(0, original.x + (shift(left, right) * 100) / width));
  const y = Math.min(100, Math.max(0, original.y + (shift(top, bottom) * 100) / height));

  if (x === original.x && y === original.y) return;
  return { pointShape: { x, y } };
}

function fitGroup(group: Placement[], styles: Project["styles"], size: Video, perSource: boolean) {
  if (perSource && !group.some((item) => item.contain)) return;
  const first = group.find((item) => !item.hidden && item.style);
  if (!first || (!perSource && !first.points?.length && !first.pointShape)) return;
  if (first.pointShape) return fitPointGroup(first, group, styles, size, perSource);

  if (styles[first.style]?.kind === "snow" && usesParticleInsets(first)) return;

  const base = first.points?.length
    ? first
    : { ...first, points: pathOf(first), closed: closedPath(first) };
  const box = perSource ? base.target.box : undefined;
  const measure = measureContour(group, styles, size, box);
  const patch = fit(base, size, box ?? screen.box, measure);
  if (patch) return { ...patch, closed: base.closed };

  return alignGroup(group, first);
}

function alignGroup(group: Placement[], first: Placement) {
  // Older saves may have fitted the same contour differently for each effect.
  if (group.length > 1 && first.points && group.some((item) => !samePath(item, first))) {
    return {
      points: first.points,
      curves: first.curves,
      closed: first.closed,
      rotationBase: undefined,
    };
  }
}

function samePath(a: Placement, b: Placement) {
  if (a.closed !== b.closed) return false;
  if (a.points === b.points && a.curves === b.curves) return true;
  return JSON.stringify([a.points, a.curves]) === JSON.stringify([b.points, b.curves]);
}

function contain(project: Project, size: Video, perSource: boolean, previous?: Project): Project {
  // Refitting an unrelated scene would mark it edited and queue its draft for auto-apply.
  const unchanged = new Set(
    previous?.items.filter((item) => previous.styles[item.style] === project.styles[item.style]),
  );
  const updated = new Map<Placement, Placement>();
  for (const group of contours(project, perSource)) {
    if (group.every((item) => unchanged.has(item))) continue;
    const patch = fitGroup(group, project.styles, size, perSource);
    if (!patch) continue;
    for (const item of group) updated.set(item, { ...item, ...patch });
  }

  return updated.size
    ? { ...project, items: project.items.map((item) => updated.get(item) ?? item) }
    : project;
}

export function containProject(project: Project, size: Video): Project {
  return contain(project, size, false);
}

export function containProjectItems(project: Project, size: Video, previous?: Project): Project {
  if (!project.items.some((item) => item.contain)) return project;
  return contain(project, size, true, previous);
}

function shiftToFit(item: Placement, size: Video, measure: Measure): Point2D[] | null {
  const pads = measure(item);
  if (!pads.some((over) => over > 0.5)) return item.points ?? null;

  const [top, right, bottom, left] = pads;
  const dx = axisShift(left, right, W / size.width);
  const dy = axisShift(top, bottom, H / size.height);
  if (!dx && !dy) return null;

  const shifted = shiftItem(item, dx, dy);
  return measure(shifted).some((pad) => pad > 0.5) ? null : (shifted.points ?? null);
}

export function contourLimits(item: Placement, project: Project, size: Video, box?: Box) {
  const key = contourKey(item);
  const group = item.contour ? project.items.filter((other) => contourKey(other) === key) : [item];
  const measure = measureContour(group, project.styles, size, box);
  const fits = (next: Partial<Placement>) =>
    !measure({ ...item, ...next }).some((pad) => pad > 0.5);

  function rotate(target: number) {
    const start = item.rotation ?? 0;
    if (!fits({})) return rotateTo(item, size, target);

    return clampDelta(
      target - start,
      0,
      true,
      (delta) => {
        const next = rotateTo(item, size, Math.round(start + delta));
        const shifted = shiftToFit({ ...item, ...next }, size, measure);
        return { patch: shifted ? { ...next, points: shifted } : next, fits: shifted !== null };
      },
      (result) => result.fits,
    ).patch;
  }

  return { fits, rotate };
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
