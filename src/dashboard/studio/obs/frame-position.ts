import { isRecord } from "../../../shared/index.js";
import type { Box, Scene, Source } from "../../../shared/scene/scene.js";
import type { ObsClient } from "../../obs/client.js";
import { itemKey } from "./scenes.js";

export interface FrameItem {
  row: Record<string, unknown>;
  rows: Record<string, unknown>[];
  sceneItemId: number;
}

export function canAlign(
  scene: Scene,
  target: Source,
  match: FrameItem | undefined,
): match is FrameItem {
  if (!match) return false;

  const { row, rows } = match;
  const transform = row.sceneItemTransform;

  if (!target.input || row.sceneItemLocked || !isRecord(transform)) return false;
  if (!scene.sources.some((source) => source.id === target.id)) return false;

  return (
    rows.some((entry) => itemKey(entry) === target.id && entry.sceneItemEnabled !== false) &&
    transform.alignment === 5 &&
    (transform.boundsType === undefined || transform.boundsType === "OBS_BOUNDS_NONE") &&
    (transform.scaleX ?? 1) === 1 &&
    (transform.scaleY ?? 1) === 1 &&
    !transform.rotation &&
    !transform.cropLeft &&
    !transform.cropTop &&
    !transform.cropRight &&
    !transform.cropBottom
  );
}

export function framePosition(transform: Record<string, unknown>, box: Box, previous?: Box) {
  const { positionX: x, positionY: y } = transform;
  if (typeof x !== "number" || typeof y !== "number") return;

  // Only a continuous session has a reliable starting point for relative movement.
  const positionX = previous ? x + box[0] - previous[0] : box[0];
  const positionY = previous ? y + box[1] - previous[1] : box[1];

  if (positionX === x && positionY === y) return;

  return { positionX, positionY };
}

export async function positionFrame(
  client: ObsClient,
  scene: Scene,
  match: FrameItem,
  box: Box,
  previous: Box | undefined,
  fresh: boolean,
): Promise<void> {
  const transform = match.row.sceneItemTransform;
  if (!fresh && (!isRecord(transform) || match.row.sceneItemLocked)) return;

  const position = fresh
    ? { alignment: 5, positionX: box[0], positionY: box[1] }
    : isRecord(transform) && framePosition(transform, box, previous);

  if (!position) return;

  await client.request("SetSceneItemTransform", {
    sceneName: scene.name,
    sceneItemId: match.sceneItemId,
    sceneItemTransform: position,
  });
}

export async function positionLayer(
  client: ObsClient,
  scene: Scene,
  match: FrameItem,
  level: number,
): Promise<void> {
  const { row, rows, sceneItemId } = match;
  const sceneName = scene.name;
  const lower = scene.sources.find((src) => src.z < level);
  const rest = rows.filter((r) => r.sceneItemId !== sceneItemId);

  const anchor = lower
    ? rest.findIndex((r) => r.sourceName === lower.input && lower.id === itemKey(r))
    : -1;

  if (lower && anchor < 0) throw Error("OBS sources changed. Refresh scenes first.");

  const index = anchor + 1;

  if (index !== row.sceneItemIndex)
    await client.request("SetSceneItemIndex", {
      sceneName,
      sceneItemId,
      sceneItemIndex: index,
    });
}
