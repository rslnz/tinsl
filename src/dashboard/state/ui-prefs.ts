import { isRecord } from "../../shared/index.js";
import type { FrameSelection } from "../frame-selection.js";

const PREFS_KEY = "tinsl-ui-prefs-v1";

export type InspectorTab = "style" | "shape";
export type CanvasBg = "checker" | "dark" | "light" | "image";

interface UiPrefs {
  collapsedCards?: Record<string, boolean>;
  inspectorTab?: InspectorTab;
  frameSelection?: FrameSelection | null;
  canvasBg?: CanvasBg;
}

function readPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? (parsed as UiPrefs) : {};
  } catch {
    return {};
  }
}

function writePrefs(update: Partial<UiPrefs> | ((prev: UiPrefs) => UiPrefs)): void {
  try {
    const prev = readPrefs();
    const next = typeof update === "function" ? update(prev) : { ...prev, ...update };
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function loadCardOpen(title: string, defaultOpen: boolean): boolean {
  const saved = readPrefs().collapsedCards?.[title];
  return typeof saved === "boolean" ? !saved : defaultOpen;
}

export function saveCardOpen(title: string, open: boolean): void {
  writePrefs((prev) => ({ ...prev, collapsedCards: { ...prev.collapsedCards, [title]: !open } }));
}

function isIndexList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => typeof entry === "number" && Number.isInteger(entry) && entry >= 0)
  );
}

function isFrameSelection(value: unknown): value is FrameSelection {
  if (!isRecord(value)) return false;
  if (typeof value.trackId !== "string" || !value.trackId) return false;

  if (value.edit === "contour") {
    return (
      isIndexList(value.vertices) &&
      (value.points === undefined || typeof value.points === "boolean")
    );
  }

  if (value.edit === "zones") {
    return isIndexList(value.zones) && typeof value.boundaries === "boolean";
  }

  return false;
}

export function loadInspectorTab(): InspectorTab {
  return readPrefs().inspectorTab === "shape" ? "shape" : "style";
}

export function saveInspectorTab(inspectorTab: InspectorTab): void {
  writePrefs({ inspectorTab });
}

export function loadCanvasBg(): CanvasBg {
  const saved = readPrefs().canvasBg;
  return saved === "dark" || saved === "light" || saved === "image" ? saved : "checker";
}

export function saveCanvasBg(canvasBg: CanvasBg): void {
  writePrefs({ canvasBg });
}

export function loadFrameSelection(): FrameSelection | null {
  const saved = readPrefs().frameSelection;
  return isFrameSelection(saved) ? saved : null;
}

export function saveFrameSelection(frameSelection: FrameSelection | null): void {
  writePrefs({ frameSelection });
}
