import { type Placement, type Style, supportsZones } from "../shared/scene/scene.js";

type InspectorMode = "general" | "contour" | "zones";

interface ZoneSelection {
  trackId: string;
  edit: "zones";
  zones: number[];
  boundaries: boolean;
}

// General has no sub-selection. A point and a styling zone can never be active together.
export type FrameSelection =
  | { trackId: string; edit: "contour"; vertices: number[]; points?: boolean }
  | ZoneSelection;

export interface SectionScope {
  select: (zone: number) => void;
  count: number;
  selected: number[];
}

export function inspectorModes(item: Placement, style: Style): InspectorMode[] {
  const modes: InspectorMode[] = ["general"];
  if (item.points?.length) modes.push("contour");
  if (!item.pointShape && supportsZones(style)) modes.push("zones");

  return modes;
}

export function zoneCount(style: Style) {
  const d = style.dividers;
  return d?.cuts.length ? d.cuts.length + Number(!d.closed) : 0;
}

export function selectContour(trackId: string, vertices: number[] = []): FrameSelection {
  return { trackId, edit: "contour", vertices };
}

export function selectShape(trackId: string): FrameSelection {
  return { trackId, edit: "contour", vertices: [], points: false };
}

export function isPointEditing(selection: FrameSelection | null): boolean {
  return selection?.edit === "contour" && selection.points !== false;
}

export function selectZones(
  trackId: string,
  zones: number[] = [],
  boundaries = zones.length === 1,
): ZoneSelection {
  return { trackId, edit: "zones", zones, boundaries: boundaries && zones.length === 1 };
}

export function multiSelect(e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }): boolean {
  return e.shiftKey || e.metaKey || e.ctrlKey;
}

export function toggleZone(
  selection: FrameSelection | null,
  trackId: string,
  index: number,
): FrameSelection {
  const current =
    selection?.edit === "zones" && selection.trackId === trackId ? selection.zones : [];
  const next = current.includes(index) ? current.filter((i) => i !== index) : [...current, index];

  return selectZones(trackId, next);
}

export function activeSelection(
  selection: FrameSelection | null,
  item?: Placement,
  style?: Style,
): FrameSelection | null {
  if (!item || !style || selection?.trackId !== item.id) return null;
  if (!inspectorModes(item, style).includes(selection.edit)) return null;

  if (selection.edit === "contour") {
    const count = item.points?.length ?? 0;
    return selection.vertices.every((i) => i >= 0 && i < count)
      ? selection
      : selectContour(item.id);
  }

  const count = zoneCount(style);
  const validZones = selection.zones.every((i) => i >= 0 && i < count);
  if (!validZones) return selectZones(item.id);

  return count > 0 && selection.zones.length >= count ? null : selection;
}
