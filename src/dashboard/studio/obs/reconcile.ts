import { remapGeometry } from "../../../shared/geometry/decoration-transform.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  custom,
  foreground,
  type Placement,
  projectMetadata,
  remapHidden,
  type Scene,
  sourceKey,
} from "../../../shared/scene/scene.js";
import { missingPlacement, restoreMissing } from "../../../shared/scene/visibility.js";
import { syncProjectDividers } from "../../../shared/zones/dividers.js";
import type { SceneList } from "../scene-context.js";
import type { DocumentState } from "../use-history.js";
import type { Output } from "./use-output.js";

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

  const { uid: _uid, input: _input, kind: _kind, ...original } = target;
  const result = {
    ...item,
    ...remapGeometry(item, target.box, source.box),
    target: { ...original, ...source, shape: target.shape },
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
    if (index === undefined) return [missingPlacement(item, key, doc.project)];

    const scene = scenes[index];
    if (!scene) return [];

    const old = previous[item.scene];
    const next = reattach(item, scene, typeof old === "string" ? undefined : old);
    return [{ ...next, scene: index }];
  });

  const scene = ids.get(keys[doc.scene] ?? "") ?? program;
  const id = items.some((item) => item.scene === scene && item.id === doc.id) ? doc.id : "";

  return {
    ...doc,
    scene,
    id,
    project: restoreMissing({
      ...projectMetadata(doc.project),
      items,
      styles: doc.project.styles,
      ...remapHidden(doc.project, (oldIndex) => ids.get(keys[oldIndex] ?? "")),
    }),
  };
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
