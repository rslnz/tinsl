import { remapGeometry } from "../../../shared/geometry/decoration-transform.js";
import {
  foreground,
  type Kind,
  type Placement,
  type Source,
  screen,
} from "../../../shared/scene/scene.js";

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

export function copyToScene(
  item: Placement,
  scene: number,
  source: Source | "original",
  sources: Source[],
  kind?: Kind,
): Placement {
  const id = crypto.randomUUID();
  const target =
    source === "original" ? { ...item.target, uid: id } : { ...source, shape: item.target.shape };
  const behind = item.level === item.target.z - 1 && target.z > 0;
  const level =
    source === "original" || target.id === screen.id
      ? foreground(sources)
      : target.z + (behind ? -1 : 1);

  return {
    ...item,
    ...remapGeometry(item, { from: item.target.box, to: target.box, kind }),
    id,
    scene,
    target,
    level,
    contour: item.contour ? id : undefined,
    layerAnchor: undefined,
    suspended: undefined,
    hidden: false,
  };
}
