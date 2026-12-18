import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  type Box,
  custom,
  foreground,
  type Placement,
  type Scene,
  sourceKey,
} from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { syncProjectDividers } from "../../../shared/zones/dividers.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";
import type { Output } from "./use-output.js";

function sameBox(a: Box, b: Box) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

function remapPoints(points: Point2D[], from: Box, to: Box): Point2D[] {
  const sx = to[2] / (from[2] || 1);
  const sy = to[3] / (from[3] || 1);
  return points.map(([x, y]) => [to[0] + (x - from[0]) * sx, to[1] + (y - from[1]) * sy]);
}

function remapCurves(curves: Placement["curves"], from: Box, to: Box): Placement["curves"] {
  if (!curves) return curves;
  const sx = to[2] / (from[2] || 1);
  const sy = to[3] / (from[3] || 1);
  const scaleHandle = (h?: Point2D): Point2D | undefined => (h ? [h[0] * sx, h[1] * sy] : h);
  const next: NonNullable<Placement["curves"]> = {};
  for (const [key, entry] of Object.entries(curves)) {
    next[Number(key)] = {
      ...entry,
      ...(entry.incoming ? { incoming: scaleHandle(entry.incoming) } : undefined),
      ...(entry.outgoing ? { outgoing: scaleHandle(entry.outgoing) } : undefined),
      ...(entry.inactive ? { inactive: scaleHandle(entry.inactive) } : undefined),
    };
  }

  return next;
}

function scaledGeometry(item: Placement, from: Box, to: Box) {
  if (!item.points?.length || sameBox(from, to)) return undefined;
  return {
    points: remapPoints(item.points, from, to),
    curves: remapCurves(item.curves, from, to),
  };
}

function layer(item: Placement, scene: Scene, old?: Scene): number {
  if (item.layerAnchor) {
    const anchor = scene.sources.find((src) => src.id === item.layerAnchor);
    if (anchor) return anchor.z + 1;
  }

  if (!old || item.level === -1) return item.level;

  if (item.level === foreground(old.sources)) return foreground(scene.sources);

  const anchor = old.sources.find((source) => source.z === item.level - 1);
  const current = scene.sources.find((source) => source.id === anchor?.id);

  return current ? current.z + 1 : Math.min(item.level, foreground(scene.sources));
}

export function reattach(item: Placement, scene: Scene, old?: Scene): Placement {
  const { target, level } = item;
  const next = layer(item, scene, old);

  if ((custom(target) && !target.input) || target.id === "screen")
    return next === level ? item : { ...item, level: next };

  const uid = sourceKey(target);
  const source = scene.sources.find((src) => src.id === uid);

  if (!source) {
    const status = scene.disabled?.includes(uid) ? "Hidden" : "Missing";

    return {
      ...item,
      hidden: true,
      suspended: item.suspended ?? !item.hidden,
      target: { ...target, id: "area", uid, name: `${target.input} (${status})` },
    };
  }

  const offset = level - target.z;
  const position = !item.layerAnchor && Math.abs(offset) === 1 ? source.z + offset : next;

  const result = {
    ...item,
    ...scaledGeometry(item, target.box, source.box),
    target: { ...source, shape: target.shape },
    level: position,
  };

  if (item.suspended !== undefined) {
    delete result.suspended;
    if (item.suspended) delete result.hidden;
  }

  return result;
}

export function reconcileDocument(
  doc: DocumentState,
  previous: Scene[] | string[],
  list: SceneList,
): DocumentState {
  const { scenes, program } = list;
  const ids = new Map(scenes.map((scene, index) => [scene.key, index]));
  const keys = previous.map((entry) => (typeof entry === "string" ? entry : entry.key));

  const items = doc.project.items.flatMap((item) => {
    const key = item.missingScene ?? keys[item.scene];
    if (!key) return [];

    const index = ids.get(key);
    if (index === undefined) return [{ ...item, scene: -1, missingScene: key }];

    const scene = scenes[index];
    if (!scene) return [];

    const old = previous[item.scene];
    const next = reattach(item, scene, typeof old === "string" ? undefined : old);
    const restored = { ...next, scene: index };
    delete restored.missingScene;

    return [restored];
  });

  const scene = ids.get(keys[doc.scene] ?? "") ?? program;
  const id = items.some((item) => item.scene === scene && item.id === doc.id) ? doc.id : "";

  return { scene, id, project: { items, styles: doc.project.styles } };
}

export function followOutput(output: Output, scene: Scene, old?: Scene, video?: Video): Output {
  const { project } = output;
  const items = project.items.map((item) => reattach(item, scene, old));

  const aligned = { ...project, items };
  const next = video ? syncProjectDividers(aligned, video) : aligned;
  if (next.styles === project.styles && JSON.stringify(items) === JSON.stringify(project.items))
    return output;

  return { ...output, project: next };
}
