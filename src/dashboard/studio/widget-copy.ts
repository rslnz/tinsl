import { mapHandles } from "../../shared/bezier.js";
import {
  blank,
  foreground,
  type Placement,
  type Project,
  type Scene,
  type Source,
  type Style,
  screen,
  sourceKey,
} from "../../shared/scene.js";

export function withStyle(project: Project, item: Placement, source: Style): Project {
  const linked = project.items.some((p) => p.id !== item.id && p.style === item.style);
  const key = linked ? crypto.randomUUID() : item.style;
  const items = linked
    ? project.items.map((p) => (p.id === item.id ? { ...p, style: key } : p))
    : project.items;

  const next = structuredClone(source);
  const dividers = project.styles[item.style]?.dividers;
  if (dividers) next.dividers = dividers;
  else delete next.dividers;
  const zones = project.styles[item.style]?.zones;
  if (zones) next.zones = zones;
  else delete next.zones;
  const original = project.styles[item.style]?.effect;
  if (original?.segmentOverrides) next.effect.segmentOverrides = original.segmentOverrides;
  if (original?.sideOverrides) next.effect.sideOverrides = original.sideOverrides;

  return { items, styles: { ...project.styles, [key]: next } };
}

function mapGeometry(
  item: Placement,
  from: Source["box"],
  to: Source["box"],
): Pick<Placement, "points" | "curves"> {
  const [fx, fy, fw, fh] = from;
  const [tx, ty, tw, th] = to;
  if (!fw || !fh) return { points: item.points, curves: item.curves };

  const mapPoint = ([px, py]: [number, number]): [number, number] => [
    tx + ((px - fx) * tw) / fw,
    ty + ((py - fy) * th) / fh,
  ];
  const points = item.points?.map(mapPoint);
  const curves = mapHandles(item.curves, mapPoint);

  return { points, curves };
}

export function sourceProject(
  items: Placement[],
  styles: Project["styles"],
  source: Source,
): Project {
  const selected: Project["styles"] = {};
  const layers = items
    .filter((item) => sourceKey(item.target) === sourceKey(source))
    .map((item) => {
      const style = styles[item.style];
      if (style) selected[item.style] = style;

      const { points, curves } = mapGeometry(item, source.box, screen.box);

      return {
        ...item,
        scene: blank,
        level: 1,
        target: { ...screen, shape: item.target.shape },
        points,
        curves,
        layerAnchor: undefined,
        suspended: undefined,
      };
    });

  return structuredClone({ items: layers, styles: selected });
}

export function appendCanvas(
  canvas: Project,
  project: Project,
  scene: number,
  sources: Scene["sources"],
  destination: Source,
) {
  const styles = { ...project.styles };
  const contours = new Map<string, string>();
  const level = destination.id === screen.id ? foreground(sources) : destination.z + 1;

  const copied = canvas.items.map((item) => {
    const id = crypto.randomUUID();
    const style = canvas.styles[item.style];
    if (style) styles[id] = structuredClone(style);

    const { points, curves } = mapGeometry(item, screen.box, destination.box);
    let contour: string | undefined;
    if (item.contour) {
      contour = contours.get(item.contour) ?? crypto.randomUUID();
      contours.set(item.contour, contour);
    }

    return {
      ...item,
      target: { ...destination, shape: item.target.shape },
      points,
      curves,
      contour,
      id,
      style: id,
      scene,
      level,
    };
  });

  return {
    scene,
    id: copied[0]?.id ?? "",
    project: { styles, items: [...project.items, ...copied] },
  };
}

export function pasteZones(style: Style, source: Style, indices: number[]): Style {
  const {
    id,
    type,
    seed,
    visible,
    segmentOverrides,
    sideOverrides,
    zoneRuns,
    curveGroups,
    ...patch
  } = source.effect;
  const overrides = { ...style.effect.segmentOverrides };
  for (const index of indices) {
    const hidden = overrides[index]?.visible === false;
    overrides[index] = { ...structuredClone(patch), ...(hidden ? { visible: false } : {}) };
  }

  return { ...style, effect: { ...style.effect, segmentOverrides: overrides } };
}
