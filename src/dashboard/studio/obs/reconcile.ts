import {
  canvasChanged,
  remapGeometry,
  resizeScreenGeometry,
} from "../../../shared/geometry/decoration-transform.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { batchesFor, outputFrame } from "../../../shared/scene/output.js";
import {
  custom,
  foreground,
  type Kind,
  type Placement,
  type Project,
  projectMetadata,
  remapHidden,
  type Scene,
  sourceKey,
} from "../../../shared/scene/scene.js";
import { missingPlacement, restoreMissing } from "../../../shared/scene/visibility.js";
import { syncProjectDividers } from "../../../shared/zones/dividers.js";
import type { Archive } from "../../obs/archive-record.js";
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

function missingSource(item: Placement, scene: Scene, uid: string): Placement {
  const { target } = item;
  const status = scene.disabled?.includes(uid) ? "Hidden" : "Missing";

  return {
    ...item,
    hidden: true,
    suspended: item.suspended ?? !item.hidden,
    target: { ...target, id: "area", uid, name: `${target.input} (${status})` },
  };
}

interface SceneChange {
  old?: Scene;
  video?: Video;
  kind?: Kind;
}

export function reattach(
  item: Placement,
  scene: Scene,
  { old, video, kind }: SceneChange = {},
): Placement {
  const { target, level } = item;
  const next = layer(item, scene, old);

  if ((custom(target) && !target.input) || target.id === "screen") {
    if (video && canvasChanged(item, video))
      return { ...item, ...resizeScreenGeometry(item, video, kind), level: next };

    return next === level ? item : { ...item, level: next };
  }

  const uid = sourceKey(target);
  const source = scene.sources.find((src) => src.id === uid);

  if (!source) return missingSource(item, scene, uid);

  const offset = level - target.z;
  const position = !item.layerAnchor && Math.abs(offset) === 1 ? source.z + offset : next;

  const { uid: _uid, input: _input, kind: _kind, ...original } = target;
  const result = {
    ...item,
    ...remapGeometry(item, { from: target.box, to: source.box, video, kind }),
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
    const next = reattach(item, scene, {
      old: typeof old === "string" ? undefined : old,
      video: list.video,
      kind: doc.project.styles[item.style]?.kind,
    });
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

function alignedProject(project: Project, scene: Scene, video?: Video, old?: Scene) {
  const items = project.items.map((item) =>
    reattach(item, scene, { old, video, kind: project.styles[item.style]?.kind }),
  );

  const aligned = { ...project, items };
  return video ? syncProjectDividers(aligned, video) : aligned;
}

export function followOutput(output: Output, scene: Scene, old?: Scene, video?: Video): Output {
  const { project } = output;
  const next = alignedProject(project, scene, video, old);
  if (
    next.styles === project.styles &&
    JSON.stringify(next.items) === JSON.stringify(project.items)
  )
    return output;

  return { ...output, project: next };
}

export function restoredFrame(
  archive: Archive,
  scene: Scene,
  video: Video,
  input: Record<string, unknown>,
) {
  // The publisher can replay an archive before Studio has opened the OBS workspace.
  const project = alignedProject(archive.project, scene, video);
  const batch = batchesFor(project).values().next().value;
  if (!batch) return;

  const [x, y, w, h] = archive.box;
  const width = typeof input.width === "number" && input.width > 0 ? input.width : w;
  const height = typeof input.height === "number" && input.height > 0 ? input.height : h;
  return outputFrame(batch, video, false, [x, y, width, height]).config;
}
