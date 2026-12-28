import { remapGeometry } from "../../shared/geometry/decoration-transform.js";
import type { Video } from "../../shared/geometry/obs-geometry.js";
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
} from "../../shared/scene/scene.js";
import { neonSection } from "../../shared/widget/neon.js";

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
  const original = project.styles[item.style]?.effect;
  if (original?.segmentOverrides) next.effect.segmentOverrides = original.segmentOverrides;
  else delete next.effect.segmentOverrides;

  return { ...project, items, styles: { ...project.styles, [key]: next } };
}

export function sourceProject(
  items: Placement[],
  styles: Project["styles"],
  source: Source,
  size?: Video,
): Project {
  const selected: Project["styles"] = {};
  const layers = items
    .filter((item) => sourceKey(item.target) === sourceKey(source))
    .map((item) => {
      const style = styles[item.style];
      if (style) selected[item.style] = style;

      return {
        ...item,
        scene: blank,
        level: 1,
        target: { ...screen, shape: item.target.shape },
        ...remapGeometry(item, {
          from: source.box,
          to: screen.box,
          video: size,
          kind: style?.kind,
        }),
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
  size?: Video,
) {
  const styles = { ...project.styles };
  const contours = new Map<string, string>();
  const level = destination.id === screen.id ? foreground(sources) : destination.z + 1;

  const copied = canvas.items.map((item) => {
    const id = crypto.randomUUID();
    const style = canvas.styles[item.style];
    if (style) styles[id] = structuredClone(style);

    let contour: string | undefined;
    if (item.contour) {
      contour = contours.get(item.contour) ?? crypto.randomUUID();
      contours.set(item.contour, contour);
    }

    return {
      ...item,
      target: { ...destination, shape: item.target.shape },
      ...remapGeometry(item, {
        from: screen.box,
        to: destination.box,
        video: size,
        kind: style?.kind,
      }),
      contour,
      id,
      style: style ? id : "",
      scene,
      level,
    };
  });

  return {
    scene,
    id: copied[0]?.id ?? "",
    project: { ...project, styles, items: [...project.items, ...copied] },
  };
}

const localFields = {
  tinsel: ["size", "fullness", "jitter", "colors", "colorMode", "sparkle"],
  cap: ["size", "overhang", "jitter", "colors"],
  icicles: ["size", "itemCount", "fullness", "sparkle", "jitter", "colors"],
} as const;

function sectionStyle({ effect, kind }: Style) {
  if (kind === "neon" && effect.neon) return { neon: neonSection(effect.neon) };
  if (kind === "lighting") return { lighting: effect.lighting };
  if (kind === "tinsel" || kind === "cap" || kind === "icicles") {
    return Object.fromEntries(
      localFields[kind]
        .filter((field) => effect[field] !== undefined)
        .map((field) => [field, effect[field]]),
    );
  }

  const { id, type, seed, visible, segmentOverrides, zoneRuns, curveGroups, ...fields } = effect;
  return fields;
}

export function pasteZones(style: Style, source: Style, indices: number[]): Style {
  const local = sectionStyle(source);
  const overrides = { ...style.effect.segmentOverrides };
  for (const index of indices) {
    const hidden = overrides[index]?.visible === false;

    overrides[index] = { ...structuredClone(local), ...(hidden ? { visible: false } : {}) };
  }

  return { ...style, effect: { ...style.effect, segmentOverrides: overrides } };
}
