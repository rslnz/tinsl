import { ellipse } from "./bezier.js";
import { splitRanges } from "./contour.js";
import { circleBox } from "./decoration-shape.js";
import type { Video } from "./obs-geometry.js";
import { initialPath } from "./path-edit.js";
import {
  closedPath,
  H,
  isWeather,
  layer,
  type Placement,
  type Project,
  pathOf,
  screen,
  W,
} from "./scene.js";
import type { Point2D } from "./widget-schema.js";

export type Preset = "line" | "rectangle" | "circle";

export function aspectOf(size: Video) {
  return (size.width * H) / (size.height * W);
}

export function preset(kind: Preset, size: Video): Partial<Placement> {
  if (kind === "line")
    return { points: initialPath(), closed: false, rounding: 0, joinAnchor: undefined };
  if (kind === "circle") return ellipse(circleBox(size));
  const [x, y, w, h] = screen.box;

  return {
    points: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    closed: true,
    rounding: 0,
    joinAnchor: undefined,
  };
}

function contourBoundaries(project: Project) {
  const cuts = new Map<string, number[]>();
  for (const item of project.items) {
    if (!item.contour || !item.ranges?.length) continue;
    const overrides = project.styles[item.style]?.effect.segmentOverrides;
    if (!overrides || !Object.keys(overrides).length) continue;
    cuts.set(item.contour, [...(cuts.get(item.contour) ?? []), ...item.ranges.flat()]);
  }

  return cuts;
}

function restoreSections(
  item: Placement,
  styles: Project["styles"],
  boundaries?: number[],
): Placement {
  const style = styles[item.style];
  if (!style || isWeather(style.kind)) return item;
  const local = style.effect.segmentOverrides;
  const { ranges, ...rest } = item;
  if (!boundaries) return ranges ? rest : item;

  // Older widgets could place style boundaries between control points.
  const split = splitRanges(
    pathOf(item),
    closedPath(item),
    item.aspect ?? 1,
    ranges ?? [],
    boundaries,
  );
  const segmentOverrides = Object.fromEntries(
    split.indices.flatMap((id, i) => {
      const patch = local?.[id];
      return patch ? [[i, patch]] : [];
    }),
  );
  if (local) styles[item.style] = { ...style, effect: { ...style.effect, segmentOverrides } };
  return { ...rest, points: split.points, rounding: 0, corners: undefined };
}

export function upgradeContours(project: Project, size: Video): Project {
  const styles = { ...project.styles };
  const cuts = contourBoundaries(project);
  const items = project.items.map((item) => {
    const style = styles[item.style];
    if (!style || isWeather(style.kind)) return item;
    if (item.contour) return restoreSections(item, styles, cuts.get(item.contour));
    const track = layer(item, style);
    if (!("type" in track) && style.effect.segmentOverrides)
      styles[item.style] = {
        ...style,
        effect: { ...style.effect, segmentOverrides: track.effects?.[0]?.segmentOverrides },
      };
    return {
      ...item,
      contour: item.id,
      points: pathOf(item),
      closed: closedPath(item),
      aspect: aspectOf(size),
      target: screen,
      offset: 0,
      insets: undefined,
    };
  });

  return { items, styles };
}

export function rotateContour(
  points: Point2D[],
  size: Video,
  degrees: number,
  factor = 1,
): Point2D[] {
  const rad = (degrees * Math.PI) / 180,
    cos = Math.cos(rad),
    sin = Math.sin(rad);
  const aspect = aspectOf(size);
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rotated: Point2D[] = points.map(([x, y]) => [
    (x - cx) * cos - ((y - cy) * sin) / aspect,
    (x - cx) * sin * aspect + (y - cy) * cos,
  ]);

  return rotated.map(([dx, dy]) => [cx + dx * factor, cy + dy * factor]);
}
