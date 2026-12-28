import * as v from "valibot";
import {
  checkDecorations,
  supportsDecorations,
  UnsupportedDecorations,
} from "../decoration-format.js";
import type { Video } from "../geometry/obs-geometry.js";
import { type Cutout, MAX_CUTOUTS } from "../widget/cutouts.js";
import {
  bounded,
  finiteNumber,
  isRecord,
  isTuple,
  pointList,
  positiveNumber,
  record,
} from "../widget/guards.js";
import type { Point2D } from "../widget/schema.js";
import { TEXTURE_PROFILES } from "../widget/textures.js";
import { validDecoration, validEffectFields, validParticles } from "../widget/validation.js";
import {
  type Box,
  type Insets,
  kinds,
  type Placement,
  type Project,
  type Source,
  type Style,
  sides,
} from "./scene.js";
import { isValidHiddenSource } from "./visibility.js";

export function checkProjectFormat(project: unknown) {
  checkDecorations(project);
  if (!isRecord(project) || !isRecord(project.styles)) return;

  for (const style of Object.values(project.styles)) {
    if (!isRecord(style) || style.kind !== "textures" || !isRecord(style.effect)) continue;
    const texture = style.effect.textures;
    if (!isRecord(texture) || typeof texture.profile !== "string") continue;
    if (!TEXTURE_PROFILES.some(({ value }) => value === texture.profile))
      throw new UnsupportedDecorations(
        `Texture material “${texture.profile}” can’t be converted. Open the original in a compatible version of tinsl to replace it.`,
      );
  }
}

const flag = v.optional(v.boolean());
const text = v.optional(v.string());
const percent = bounded(0, 100);

const dimension = v.pipe(bounded(1, 16384), v.integer());
const canvasSize = record({ width: dimension, height: dimension });

export function isCanvasSize(value: unknown): value is Video {
  return v.is(canvasSize, value);
}

const source = record({
  id: v.string(),
  name: v.string(),
  box: v.custom<Box>((value) => isTuple(value, 4)),
  z: finiteNumber,
  uid: text,
  input: text,
});

function indexed<T>(entry: v.GenericSchema<unknown, T>) {
  return v.custom<Record<number, T>>(
    (value) =>
      isRecord(value) &&
      Object.entries(value).every(([key, item]) => /^\d+$/.test(key) && v.is(entry, item)),
  );
}

const handle = v.optional(v.custom<Point2D>((value) => isTuple(value, 2)));
const curves = v.optional(
  indexed(
    record({
      tension: v.optional(finiteNumber),
      smooth: flag,
      linked: flag,
      incoming: handle,
      outgoing: handle,
    }),
  ),
);

const contour = {
  rotation: v.optional(finiteNumber),
  lockRatio: flag,
  rotationBase: v.optional(record({ angle: finiteNumber, curves, points: pointList(2) })),
  curves,
  corners: v.optional(indexed(percent)),
  contour: text,
  rounding: v.optional(percent),
  aspect: v.optional(positiveNumber),
};

const cutout = record({
  ...contour,
  id: v.string(),
  name: v.string(),
  hidden: flag,
  softness: percent,
  points: pointList(3),
});

function validCutouts(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > MAX_CUTOUTS) return false;
  const ids = new Set<string>();
  for (const item of value) {
    if (!v.is(cutout, item) || !item.id || ids.has(item.id)) return false;
    ids.add(item.id);
  }

  return true;
}

const placementFields = {
  ...contour,
  id: v.string(),
  name: text,
  style: v.string(),
  scene: v.custom<number>(Number.isSafeInteger),
  target: v.custom<Source>((value) => v.is(source, value)),
  edge: v.picklist(["Around", ...sides]),
  level: finiteNumber,
  layerAnchor: text,
  hidden: flag,
  // A missing scene can return through OBS undo, even after a reload.
  missingScene: text,
  suspended: flag,
  closed: flag,
  savedClosed: flag,
  joinAnchor: v.optional(v.picklist(["start", "end"])),
  offset: finiteNumber,
  insets: v.optional(
    v.custom<Partial<Insets>>(
      (value) => isRecord(value) && Object.values(value).every(Number.isFinite),
    ),
  ),
  points: v.optional(pointList(2)),
  cutouts: v.optional(v.custom<Cutout[]>(validCutouts)),
};

const placement = record({
  ...placementFields,
  contain: flag,
  missingVisibility: v.optional(record({ scene: v.boolean(), source: v.boolean() })),
  pointShape: v.optional(record({ x: finiteNumber, y: finiteNumber })),
  pixelCanvas: v.optional(canvasSize),
});

const placementV1 = record({
  ...placementFields,
  contain: flag,
  pointShape: v.optional(record({ x: percent, y: percent })),
});

export type SourceFields = v.InferOutput<typeof source>;
export type PlacementFields = v.InferOutput<typeof placement>;

function validPlacement(item: Placement, styles: Project["styles"]): boolean {
  if (item.missingScene === undefined && item.missingVisibility !== undefined) return false;
  if (item.pointShape && (item.points || !item.contour)) return false;
  if (!item.style) return !!item.contour;
  if (!Object.hasOwn(styles, item.style)) return false;
  const style = styles[item.style];
  if (!style || (style.kind === "snow" && item.points && item.points.length < 3)) return false;
  return !item.pointShape || (style.kind !== "snow" && style.kind !== "textures");
}

const dividers = record({
  cuts: v.array(finiteNumber),
  closed: v.boolean(),
  percent: flag,
  splitSeam: flag,
  pinnedStart: flag,
  pins: v.optional(v.array(v.custom<number>(Number.isInteger))),
});

function validDividers(value: unknown) {
  return (
    value === undefined ||
    (v.is(dividers, value) &&
      (!value.pins || value.pins.length === value.cuts.length) &&
      orderedCuts(value.cuts, value.closed))
  );
}

function orderedCuts(cuts: number[], closed: boolean) {
  if (cuts.length < (closed ? 2 : 1)) return false;

  const origin = closed ? (cuts[0] ?? 0) : 0;
  let previous = -1;

  for (const n of cuts) {
    if (n < 0 || n >= 1 || (!closed && !n)) return false;
    const offset = n - origin + Number(n < origin);
    if (offset <= previous) return false;
    previous = offset;
  }

  return true;
}

function validKind(
  kind: string,
  effect: Record<string, unknown>,
  weather: Record<string, unknown>,
): boolean {
  if (kind === "snow") {
    return (
      typeof effect.id === "string" &&
      validParticles(weather) &&
      validEffectFields(effect) &&
      (effect.segmentOverrides === undefined ||
        (isRecord(effect.segmentOverrides) &&
          Object.values(effect.segmentOverrides).every(
            (part) => isRecord(part) && validEffectFields(part),
          )))
    );
  }

  if (!validDecoration(effect)) return false;
  if (kind === "lights") return effect.type === "garland" && effect.kind !== "tinsel";
  return (
    effect.type === kind ||
    (kind === "tinsel" && effect.type === "garland" && effect.kind === "tinsel")
  );
}

function validStyle(value: unknown): boolean {
  if (!isRecord(value) || typeof value.kind !== "string" || !Object.hasOwn(kinds, value.kind))
    return false;

  const { effect, weather } = value;
  if (
    !isRecord(effect) ||
    !isRecord(weather) ||
    (value.kind !== "snow" && !validEffectFields(weather))
  )
    return false;

  return validKind(value.kind, effect, weather) && validDividers(value.dividers);
}

// Record parsers can skip reserved keys that must be rejected.
function validStyles(value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([key, style]) => !!key && !Object.hasOwn(Object.prototype, key) && validStyle(style),
    )
  );
}

const styles = v.custom<Record<string, Style>>(validStyles);
const projectV1 = record({ styles, items: v.array(placementV1) });

const project = record({
  styles,
  items: v.array(placement),
  hiddenScenes: v.optional(
    v.array(v.custom<number>((s) => typeof s === "number" && Number.isSafeInteger(s) && s >= 0)),
  ),
  hiddenSources: v.optional(v.array(v.custom<string>(isValidHiddenSource))),
});

export type ProjectFields = v.InferOutput<typeof project>;

export function isSceneProject(value: unknown): value is Project {
  if (!isRecord(value) || !supportsDecorations(value)) return false;
  if ((value.schemaVersion ?? 1) === 1 && !v.is(projectV1, value)) return false;

  // Preserved extensions can become known fields in v2. Check them before use.
  if (!v.is(project, value)) return false;

  const ids = new Set<string>();
  for (const item of value.items) {
    if (!item.id || ids.has(item.id) || !validPlacement(item, value.styles)) return false;
    ids.add(item.id);
  }

  return true;
}
