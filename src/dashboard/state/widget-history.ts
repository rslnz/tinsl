import type { EditorWidget } from "../../shared/index.js";

const MAX_HISTORY = 40;

export interface WidgetHistory {
  undo: string[];
  redo: string[];
  pending?: string;
}

const EMPTY_HISTORY: WidgetHistory = { undo: [], redo: [] };

export function recordWidgetEdit(
  history: WidgetHistory | undefined,
  before: EditorWidget,
  after: EditorWidget,
  record: boolean,
): WidgetHistory {
  const current = history ?? EMPTY_HISTORY;
  if (before === after && (!record || !current.pending)) return current;

  const baseline = current.pending ?? JSON.stringify(before);
  const updated = JSON.stringify(after);

  if (baseline === updated) {
    return current.pending ? { ...current, pending: undefined } : current;
  }

  if (!record) {
    return current.pending ? current : { ...current, pending: baseline };
  }

  return { undo: [...current.undo, baseline].slice(-MAX_HISTORY), redo: [] };
}

export function stepWidgetHistory(
  history: WidgetHistory | undefined,
  widget: EditorWidget,
  direction: "undo" | "redo",
): { widget: EditorWidget; history: WidgetHistory } | null {
  const ready = recordWidgetEdit(history, widget, widget, true);
  const target = ready[direction].at(-1);
  if (!target) return null;

  const opposite = direction === "undo" ? "redo" : "undo";
  return {
    widget: JSON.parse(target) as EditorWidget,
    history: {
      ...ready,
      [direction]: ready[direction].slice(0, -1),
      [opposite]: [...ready[opposite], JSON.stringify(widget)].slice(-MAX_HISTORY),
    },
  };
}
