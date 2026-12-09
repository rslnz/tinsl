const PREFS_KEY = "tinsl-ui-prefs-v1";

interface UiPrefs {
  elementsCollapsed?: boolean;
  elementsHeight?: number;
  collapsedGroups?: string[];
  collapsedCards?: Record<string, boolean>;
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

export function loadElementsCollapsed(): boolean {
  return Boolean(readPrefs().elementsCollapsed);
}

export function saveElementsCollapsed(collapsed: boolean): void {
  writePrefs({ elementsCollapsed: collapsed });
}

export function loadElementsHeight(fallback: number): number {
  const val = readPrefs().elementsHeight;
  return typeof val === "number" && val >= 72 && val <= 480 ? val : fallback;
}

export function saveElementsHeight(height: number): void {
  writePrefs({ elementsHeight: Math.round(height) });
}

export function loadCollapsedGroups(): Set<string> {
  const list = readPrefs().collapsedGroups;
  return new Set(
    Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : [],
  );
}

export function saveCollapsedGroups(ids: ReadonlySet<string>): void {
  writePrefs({ collapsedGroups: [...ids] });
}

export function loadCardOpen(title: string, defaultOpen: boolean): boolean {
  const saved = readPrefs().collapsedCards?.[title];
  return typeof saved === "boolean" ? !saved : defaultOpen;
}

export function saveCardOpen(title: string, open: boolean): void {
  const prev = readPrefs().collapsedCards ?? {};
  writePrefs({ collapsedCards: { ...prev, [title]: !open } });
}
