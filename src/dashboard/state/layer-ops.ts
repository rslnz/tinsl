import type { DecorTrack } from "../../shared/index.js";

const UI_STORAGE_KEY = "tinsl-ui-v1";

export interface PersistedUiSelection {
  selectedTrackIds: string[];
}

export function loadUiSelection(
  widgetId: string,
  tracks: readonly { id: string }[],
  readLegacy: boolean,
): PersistedUiSelection | null {
  try {
    const raw =
      localStorage.getItem(`${UI_STORAGE_KEY}:${widgetId}`) ??
      (readLegacy ? localStorage.getItem(UI_STORAGE_KEY) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedUiSelection>;
    const trackIds = new Set(tracks.map((t) => t.id));
    const selectedTrackIds = Array.isArray(parsed.selectedTrackIds)
      ? parsed.selectedTrackIds.filter((id) => trackIds.has(id))
      : [];
    return { selectedTrackIds };
  } catch {
    return null;
  }
}

export function saveUiSelection(widgetId: string, sel: PersistedUiSelection): void {
  try {
    localStorage.setItem(`${UI_STORAGE_KEY}:${widgetId}`, JSON.stringify(sel));
  } catch {
    // Ignore storage errors
  }
}

export function isVerticalPath(track: DecorTrack): boolean {
  if (track.kind !== "path" || !track.points || track.points.length < 2) return false;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of track.points) {
    minX = Math.min(minX, pt[0]);
    maxX = Math.max(maxX, pt[0]);
    minY = Math.min(minY, pt[1]);
    maxY = Math.max(maxY, pt[1]);
  }

  return maxY - minY > 0.08 && maxX - minX < (maxY - minY) * 0.25;
}

export function isBottomOrSmoothTrack(track: DecorTrack): boolean {
  if (track.smooth) return true;
  if (track.kind !== "path" || !track.points || track.points.length < 2) return false;
  return track.points.every((p) => p[1] >= 0.85);
}

export function shiftItemInArray<T>(
  items: readonly T[],
  index: number,
  direction: "up" | "down",
): T[] {
  // Higher index = closer to front (top of reversed z-order list)
  const target = direction === "up" ? index + 1 : index - 1;
  if (index < 0 || target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const item = next[index];
  const swap = next[target];
  if (item === undefined || swap === undefined) return [...items];
  next[index] = swap;
  next[target] = item;
  return next;
}

export type DropPosition = "before" | "after";

export function shiftSelectedLayers<T extends { id: string }>(
  tracks: readonly T[],
  selectedTrackIds: readonly string[],
  direction: "up" | "down",
): T[] {
  const sel = new Set(selectedTrackIds);
  let next = [...tracks];
  const indices = next.map((t, i) => (sel.has(t.id) ? i : -1)).filter((i) => i >= 0);
  const ordered = direction === "up" ? [...indices].reverse() : indices;
  for (const idx of ordered) {
    next = shiftItemInArray(next, idx, direction);
  }

  return next;
}
