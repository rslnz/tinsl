import { type Placement, place, type Source, type Style } from "../../../shared/scene/scene.js";

export function levels(sources: Source[]) {
  const levels = new Map<number, string>();

  for (const src of [...sources].reverse()) {
    levels.set(src.z + 1, `Above ${src.name}`);
  }

  return [...levels].sort(([a], [b]) => b - a);
}

export function layerName(sources: Source[], level: number) {
  const upper = sources.find((src) => src.z === level + 1);

  return upper
    ? `Below ${upper.name}`
    : (levels(sources).find(([n]) => n === level)?.[1] ?? "Foreground");
}

export function moveTo(
  p: Placement,
  style: Style,
  scene: number,
  src: Source,
  sources: Source[],
): Placement {
  const dest = place(style.kind, scene, src, p.id, p.style, sources);

  return {
    ...dest,
    target: { ...dest.target, shape: p.target.shape },
    edge: p.edge,
    offset: p.offset,
    insets: p.insets,
    level: p.level === p.target.z - 1 && src.z > 0 ? src.z - 1 : dest.level,
  };
}
