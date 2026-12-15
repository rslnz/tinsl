import type { FrameSelection } from "../frame-selection.js";

const PREFS_KEY = "tinsl-ui-prefs-v1";

export type InspectorTab = "style" | "shape";

interface UiPrefs {
  collapsedCards?: Record<string, boolean>;
  inspectorTab?: InspectorTab;
  frameSelection?: FrameSelection | null;
}

function readPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as UiPrefs) : {};
  } catch {
    return {};
  }
}

function writePrefs(patch: Partial<UiPrefs>): void {
  try {
    const next = { ...readPrefs(), ...patch };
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
  const prev = readPrefs().collapsedCards ?? {};
  writePrefs({ collapsedCards: { ...prev, [title]: !open } });
}

function isIndexList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => typeof entry === "number" && Number.isInteger(entry) && entry >= 0)
  );
}

function isFrameSelection(value: unknown): value is FrameSelection {
  if (!value || typeof value !== "object") return false;
  const raw = value as Record<string, unknown>;
  if (typeof raw.trackId !== "string" || !raw.trackId) return false;

  if (raw.edit === "contour") {
    return (
      isIndexList(raw.vertices) && (raw.points === undefined || typeof raw.points === "boolean")
    );
  }

  if (raw.edit === "zones") {
    return isIndexList(raw.zones) && typeof raw.boundaries === "boolean";
  }

  return false;
}

export function loadInspectorTab(): InspectorTab {
  return readPrefs().inspectorTab === "shape" ? "shape" : "style";
}

export function saveInspectorTab(inspectorTab: InspectorTab): void {
  writePrefs({ inspectorTab });
}

export function loadFrameSelection(): FrameSelection | null {
  const saved = readPrefs().frameSelection;
  return isFrameSelection(saved) ? saved : null;
}

export function saveFrameSelection(frameSelection: FrameSelection | null): void {
  writePrefs({ frameSelection });
}
