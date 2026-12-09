import type { DecorEffect, DecorTrack, EffectType } from "@tinsl/shared";

const UI_STORAGE_KEY = "tinsl-ui-v1";

export interface PersistedUiSelection {
  selectedTrackIds: string[];
  selectedGroupId?: string | null;
  selectedEffectIds: string[];
  selectedSide: number | null;
}

export function loadUiSelection(
  tracks: readonly DecorTrack[],
  groupIdsList: readonly string[] = [],
): PersistedUiSelection | null {
  try {
    const raw = localStorage.getItem(UI_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedUiSelection>;
    const trackIds = new Set(tracks.map((t) => t.id));
    const groupIds = new Set(groupIdsList);
    const effectIds = new Set(tracks.flatMap((t) => t.effects.map((e) => e.id)));
    const selectedGroupId =
      typeof parsed.selectedGroupId === "string" && groupIds.has(parsed.selectedGroupId)
        ? parsed.selectedGroupId
        : null;
    const selectedTrackIds = selectedGroupId
      ? []
      : Array.isArray(parsed.selectedTrackIds)
        ? parsed.selectedTrackIds.filter((id) => trackIds.has(id))
        : [];
    const selectedEffectIds = selectedGroupId
      ? []
      : Array.isArray(parsed.selectedEffectIds)
        ? parsed.selectedEffectIds.filter((id) => effectIds.has(id))
        : [];
    const selectedSide =
      typeof parsed.selectedSide === "number" &&
      parsed.selectedSide >= 0 &&
      parsed.selectedSide <= 3
        ? parsed.selectedSide
        : null;
    return { selectedTrackIds, selectedGroupId, selectedEffectIds, selectedSide };
  } catch {
    return null;
  }
}

export function saveUiSelection(sel: PersistedUiSelection): void {
  try {
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify(sel));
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
  for (const [x, y] of track.points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return maxX - minX < 0.04 && maxY - minY > 0.1;
}

export function isBottomOrSmoothTrack(track: DecorTrack): boolean {
  if (track.smooth) return true;
  if (track.kind !== "path" || !track.points || track.points.length < 2) return false;
  return track.points.every(([, y]) => y >= 0.85);
}

export function findEffectById(
  tracks: readonly DecorTrack[],
  effectId: string,
): { track: DecorTrack; effect: DecorEffect } | null {
  for (const track of tracks) {
    const effect = track.effects.find((e) => e.id === effectId);
    if (effect) return { track, effect };
  }
  return null;
}

export function selectEffectsWithTypeGuard(
  tracks: readonly DecorTrack[],
  currentEffectIds: readonly string[],
  trackId: string,
  effectId: string,
  multi: boolean,
): { selectedTrackIds: string[]; selectedEffectIds: string[] } {
  if (!multi) {
    return { selectedTrackIds: [trackId], selectedEffectIds: [effectId] };
  }

  const target = findEffectById(tracks, effectId);
  if (!target) {
    return { selectedTrackIds: [trackId], selectedEffectIds: [effectId] };
  }

  const firstExisting = currentEffectIds[0] ? findEffectById(tracks, currentEffectIds[0]) : null;
  const sameType: boolean =
    !firstExisting || (firstExisting.effect.type as EffectType) === target.effect.type;

  const base = sameType ? currentEffectIds : [];
  const nextEffects = base.includes(effectId)
    ? base.filter((id) => id !== effectId)
    : [...base, effectId];
  const finalEffects = nextEffects.length > 0 ? nextEffects : [effectId];

  const ownerTrackIds = new Set<string>();
  for (const id of finalEffects) {
    const found = findEffectById(tracks, id);
    if (found) ownerTrackIds.add(found.track.id);
  }

  return {
    selectedTrackIds: ownerTrackIds.size > 0 ? [...ownerTrackIds] : [trackId],
    selectedEffectIds: finalEffects,
  };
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

export function moveEffectAcrossTracks(
  tracks: readonly DecorTrack[],
  fromTrackId: string,
  effectId: string,
  toTrackId: string,
  targetEffectId?: string,
  position: DropPosition = "before",
): DecorTrack[] {
  const source = tracks.find((t) => t.id === fromTrackId);
  const moved = source?.effects.find((e) => e.id === effectId);
  if (!moved) return [...tracks];

  return tracks.map((track) => {
    let effects =
      track.id === fromTrackId
        ? track.effects.filter((e) => e.id !== effectId)
        : [...track.effects];
    if (track.id !== toTrackId) return { ...track, effects };

    if (targetEffectId) {
      const idx = effects.findIndex((e) => e.id === targetEffectId);
      if (idx >= 0) {
        // List is displayed in reverse z-order: visual "before" is higher array index (idx + 1)
        const insertAt = position === "before" ? idx + 1 : idx;
        effects = [...effects.slice(0, insertAt), moved, ...effects.slice(insertAt)];
        return { ...track, effects };
      }
    }
    return { ...track, effects: [...effects, moved] };
  });
}

export function shiftSelectedLayers(
  tracks: readonly DecorTrack[],
  selectedTrackIds: readonly string[],
  selectedEffectIds: readonly string[],
  direction: "up" | "down",
): DecorTrack[] {
  if (selectedEffectIds.length > 0) {
    const sel = new Set(selectedEffectIds);
    return tracks.map((track) => {
      if (!track.effects.some((e) => sel.has(e.id))) return track;
      let next = [...track.effects];
      const indices = next.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0);
      const ordered = direction === "up" ? [...indices].reverse() : indices;
      for (const idx of ordered) {
        next = shiftItemInArray(next, idx, direction);
      }
      return { ...track, effects: next };
    });
  }

  const sel = new Set(selectedTrackIds);
  let next = [...tracks];
  const indices = next.map((t, i) => (sel.has(t.id) ? i : -1)).filter((i) => i >= 0);
  const ordered = direction === "up" ? [...indices].reverse() : indices;
  for (const idx of ordered) {
    next = shiftItemInArray(next, idx, direction);
  }
  return next;
}
