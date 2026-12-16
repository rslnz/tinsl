import { isWeather, type Placement, type Project } from "../../../shared/scene/scene.js";

type ShapeEntry = { kind: "shape"; id: string; contour: string; items: Placement[] };

export type LayerEntry = { kind: "weather"; id: string; items: [Placement] } | ShapeEntry;

// Returns entries in front-to-back display order (top of list = drawn on top).
export function layerEntries(list: Placement[], styles: Project["styles"]): LayerEntry[] {
  const entries: LayerEntry[] = [];
  const byContour = new Map<string, ShapeEntry>();

  for (let i = list.length - 1; i >= 0; i -= 1) {
    const item = list[i];
    if (!item) continue;

    const kind = styles[item.style]?.kind;
    if (!item.contour || (kind && isWeather(kind))) {
      entries.push({ kind: "weather", id: item.id, items: [item] });
      continue;
    }

    const existing = byContour.get(item.contour);
    if (existing) existing.items.push(item);
    else {
      const group: ShapeEntry = {
        kind: "shape",
        id: item.contour,
        contour: item.contour,
        items: [item],
      };
      byContour.set(item.contour, group);
      entries.push(group);
    }
  }

  return entries;
}

function applyOrder(all: Placement[], entries: LayerEntry[]): Placement[] {
  const ordered = [...entries].reverse().flatMap((entry) => [...entry.items].reverse());
  const scoped = new Set(ordered.map((item) => item.id));
  let cursor = 0;

  return all.map((item) => {
    if (!scoped.has(item.id)) return item;
    const next = ordered[cursor];
    cursor += 1;
    return next ?? item;
  });
}

function moveInArray<T>(list: T[], from: number, to: number): T[] | null {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return null;

  const next = list.slice();
  const [moved] = next.splice(from, 1);
  if (!moved) return null;
  next.splice(to, 0, moved);

  return next;
}

export function reorderEntries(
  all: Placement[],
  entries: LayerEntry[],
  fromId: string,
  toIndex: number,
): Placement[] | null {
  const from = entries.findIndex((entry) => entry.id === fromId);
  const next = moveInArray(entries, from, toIndex);
  if (!next) return null;

  return applyOrder(all, next);
}

export function reorderWithinShape(
  all: Placement[],
  entries: LayerEntry[],
  contour: string,
  fromItemId: string,
  toIndex: number,
): Placement[] | null {
  const groupIndex = entries.findIndex(
    (entry) => entry.kind === "shape" && entry.contour === contour,
  );
  const group = entries[groupIndex];
  if (group?.kind !== "shape") return null;

  const from = group.items.findIndex((item) => item.id === fromItemId);
  const nextItems = moveInArray(group.items, from, toIndex);
  if (!nextItems) return null;

  const nextEntries = entries.map((entry, idx) =>
    idx === groupIndex ? { ...group, items: nextItems } : entry,
  );

  return applyOrder(all, nextEntries);
}
