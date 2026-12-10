const PREFS_KEY = "tinsl-ui-prefs-v1";

interface UiPrefs {
  elementsCollapsed?: boolean;
  widgetsCollapsed?: boolean;
  elementsHeight?: number;
  widgetListHeight?: number;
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

export function loadWidgetsCollapsed(): boolean {
  return readPrefs().widgetsCollapsed === true;
}

export function saveWidgetsCollapsed(collapsed: boolean): void {
  writePrefs({ widgetsCollapsed: collapsed });
}

export const MIN_WIDGET_LIST_HEIGHT = 48;
export const MAX_WIDGET_LIST_HEIGHT = 480;

export function loadWidgetListHeight(): number | undefined {
  const { widgetListHeight, elementsHeight } = readPrefs();
  const height = widgetListHeight ?? elementsHeight;
  if (
    typeof height === "number" &&
    height >= MIN_WIDGET_LIST_HEIGHT &&
    height <= MAX_WIDGET_LIST_HEIGHT
  ) {
    return height;
  }
}

export function saveWidgetListHeight(height: number): void {
  writePrefs({ widgetListHeight: Math.round(height) });
}

export function loadCardOpen(title: string, defaultOpen: boolean): boolean {
  const saved = readPrefs().collapsedCards?.[title];
  return typeof saved === "boolean" ? !saved : defaultOpen;
}

export function saveCardOpen(title: string, open: boolean): void {
  const prev = readPrefs().collapsedCards ?? {};
  writePrefs({ collapsedCards: { ...prev, [title]: !open } });
}
