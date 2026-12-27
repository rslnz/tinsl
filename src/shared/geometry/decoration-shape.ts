import { type Box, H, type Placement, screen, W } from "../scene/scene.js";
import type { Point2D } from "../widget/schema.js";
import { ellipse } from "./bezier.js";
import type { Video } from "./obs-geometry.js";
import { initialPath, movePath } from "./path-edit.js";

export type Preset = "line" | "rectangle" | "circle";

export function presetInBox(
  kind: Preset,
  [bx, by, bw, bh]: Box,
  size: Video,
  clamp = false,
): Partial<Placement> {
  if (kind === "line") {
    const cy = by + bh / 2;
    return {
      points: [
        [bx, cy],
        [bx + bw, cy],
      ],
      closed: false,
      rounding: 0,
      joinAnchor: undefined,
    };
  }

  if (kind === "circle") {
    const pxW = (bw / W) * size.width;
    const pxH = (bh / H) * size.height;
    const diameter = clamp ? Math.min(pxW, pxH, size.width, size.height) : Math.min(pxW, pxH);
    const w = (diameter / size.width) * W;
    const h = (diameter / size.height) * H;

    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const x = clamp ? Math.max(0, Math.min(W - w, cx - w / 2)) : cx - w / 2;
    const y = clamp ? Math.max(0, Math.min(H - h, cy - h / 2)) : cy - h / 2;

    return ellipse([x, y, w, h]);
  }

  return {
    points: [
      [bx, by],
      [bx + bw, by],
      [bx + bw, by + bh],
      [bx, by + bh],
    ],
    closed: true,
    rounding: 0,
    joinAnchor: undefined,
  };
}

export function preset(kind: Preset, size: Video): Partial<Placement> {
  if (kind === "line")
    return { points: initialPath(), closed: false, rounding: 0, joinAnchor: undefined };
  if (kind === "circle") return ellipse(circleBox(size));
  return presetInBox(kind, screen.box, size);
}

export function widgetPlacement(item: Placement, items: Placement[]): Placement {
  const points = initialPath();
  const rows = items.flatMap((entry) => entry.points?.[0]?.[1] ?? []);
  let dy = 0;
  for (let i = 0; i <= items.length; i++) {
    const offset = Math.ceil(i / 2) * 56 * (i % 2 === 0 ? -1 : 1);
    if (Math.abs(offset) > H / 2 - 24) break;
    if (rows.every((y) => Math.abs(y - H / 2 - offset) > 25)) {
      dy = offset;
      break;
    }
  }

  return {
    ...item,
    contour: item.id,
    offset: 0,
    points: movePath(points, null, 0, dy),
  };
}

export function circleBox(
  size: Video,
  diameter = Math.min(size.width, size.height),
): [number, number, number, number] {
  const width = (W * diameter) / size.width;
  const height = (H * diameter) / size.height;
  return [(W - width) / 2, (H - height) / 2, width, height];
}

export function copyShape(item: Placement): Partial<Placement> {
  const { target, points, closed, joinAnchor, offset, insets, edge } = item;
  return structuredClone({
    pointShape: item.pointShape,
    target,
    points,
    rounding: item.rounding,
    corners: item.corners,
    curves: item.curves,
    rotation: item.rotation,
    rotationBase: item.rotationBase,
    lockRatio: item.lockRatio,
    closed,
    joinAnchor,
    offset,
    insets,
    edge,
    savedClosed: undefined,
  });
}

export function duplicateShape(item: Placement, id: string): Placement {
  const copy = structuredClone({
    ...item,
    id,
    contour: item.contour ? id : undefined,
    rotationBase: undefined,
    style: id,
    hidden: undefined,
  });
  if (copy.pointShape) {
    const x = copy.pointShape.x;
    copy.pointShape.x = x + (x > 90 ? -8 : 8);
  }

  if (copy.points) {
    const dy = copy.points.every(([, y]) => y <= H - 36) ? 36 : -36;
    copy.points = movePath(copy.points, null, 0, dy);
  }

  return copy;
}

export function lineGeometry(points: Point2D[], size: Video, rotate = false) {
  const [a, b] = points;
  if (!a || !b || points.length !== 2) return;
  const dx = ((b[0] - a[0]) * size.width) / W;
  const dy = ((b[1] - a[1]) * size.height) / H;
  const length = Math.hypot(dx, dy);
  if (!length) return;

  const angle = Math.atan2(dy, dx) + (rotate ? Math.PI / 2 : 0);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const max = Math.min(size.width / Math.abs(ux), size.height / Math.abs(uy));

  const cx = (a[0] + b[0]) / 2,
    cy = (a[1] + b[1]) / 2;

  function resize(value: number, radians = angle): Point2D[] {
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const limited = Math.min(value, size.width / Math.abs(cos), size.height / Math.abs(sin));
    const w = (cos * limited * W) / size.width;
    const h = (sin * limited * H) / size.height;
    const x = Math.max(Math.abs(w) / 2, Math.min(W - Math.abs(w) / 2, cx));
    const y = Math.max(Math.abs(h) / 2, Math.min(H - Math.abs(h) / 2, cy));
    return [
      [x - w / 2, y - h / 2],
      [x + w / 2, y + h / 2],
    ];
  }

  return {
    length: Math.round(length),
    max: Math.round(max),
    resize,
    angle: Math.round((angle * 180) / Math.PI),
    turn: (degrees: number) => resize(length, (degrees * Math.PI) / 180),
  };
}
