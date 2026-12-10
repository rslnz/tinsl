import type { WidgetKind } from "@tinsl/shared";
import { type Dispatch, type SetStateAction, useEffect } from "react";
import type { SelectedVertex } from "./stage/stage-geometry.js";
import type { EditorAction } from "./state/editor-store.js";

function isEditableElement(el: HTMLElement | null): boolean {
  return (
    el?.tagName === "INPUT" ||
    el?.tagName === "TEXTAREA" ||
    el?.tagName === "SELECT" ||
    Boolean(el?.isContentEditable)
  );
}

type ShortcutAction =
  | "escape"
  | "undo"
  | "redo"
  | "copy"
  | "paste"
  | "pause"
  | "keys"
  | "delete"
  | "layerUp"
  | "layerDown"
  | "nudgeLeft"
  | "nudgeRight"
  | "nudgeUp"
  | "nudgeDown"
  | null;

const CODE_SHORTCUTS: Record<string, ShortcutAction> = {
  Space: "pause",
  Delete: "delete",
  Backspace: "delete",
  BracketRight: "layerUp",
  BracketLeft: "layerDown",
  ArrowLeft: "nudgeLeft",
  ArrowRight: "nudgeRight",
  ArrowUp: "nudgeUp",
  ArrowDown: "nudgeDown",
};

function resolveModShortcut(e: KeyboardEvent): ShortcutAction {
  if (e.code === "KeyY") return "redo";
  if (e.code === "KeyZ") return e.shiftKey ? "redo" : "undo";
  if (e.code === "KeyC" && !e.shiftKey && !window.getSelection()?.toString()) return "copy";
  if (e.code === "KeyV" && !e.shiftKey) return "paste";
  return null;
}

// Match physical key codes so shortcuts work on Cyrillic and other non-Latin layouts
function resolveShortcutAction(e: KeyboardEvent): ShortcutAction {
  if (e.code === "Escape") return "escape";
  if (isEditableElement(e.target as HTMLElement | null)) return null;
  if (e.metaKey || e.ctrlKey) return resolveModShortcut(e);
  if (e.key === "?") return "keys";
  return CODE_SHORTCUTS[e.code] ?? null;
}

interface DashboardShortcuts {
  activeTab: WidgetKind;
  dispatch: Dispatch<EditorAction>;
  keysOpen: boolean;
  closeWidgetDialog?: () => void;
  closeSidebar?: () => void;
  urlModalOpen: boolean;
  selectedVertex: SelectedVertex | null;
  setSelectedVertex: (vertex: SelectedVertex | null) => void;
  setKeysOpen: Dispatch<SetStateAction<boolean>>;
  setUrlModalOpen: (open: boolean) => void;
  setPaused: Dispatch<SetStateAction<boolean>>;
  deleteSelected: () => void;
  nudgeSelected: (dx: number, dy: number) => void;
}

export function useDashboardShortcuts({
  activeTab,
  dispatch,
  keysOpen,
  closeWidgetDialog,
  closeSidebar,
  urlModalOpen,
  selectedVertex,
  setSelectedVertex,
  setKeysOpen,
  setUrlModalOpen,
  setPaused,
  deleteSelected,
  nudgeSelected,
}: DashboardShortcuts): void {
  useEffect(() => {
    const actions: Record<Exclude<ShortcutAction, null>, (e: KeyboardEvent) => void> = {
      escape:
        closeSidebar ??
        (() => {
          if (keysOpen || urlModalOpen) {
            setKeysOpen(false);
            setUrlModalOpen(false);
            return;
          }

          if (selectedVertex) {
            setSelectedVertex(null);
            return;
          }

          dispatch({ type: "clearSelection" });
        }),
      undo: () => {
        setSelectedVertex(null);
        dispatch({ type: "undo" });
      },
      redo: () => {
        setSelectedVertex(null);
        dispatch({ type: "redo" });
      },
      copy: () => {
        if (activeTab === "decor") dispatch({ type: "copySelectedTracks" });
      },
      paste: () => {
        if (activeTab === "decor") {
          setSelectedVertex(null);
          dispatch({ type: "pasteTracks" });
        }
      },
      pause: () => setPaused((prev) => !prev),
      keys: () => setKeysOpen((prev) => !prev),
      delete: deleteSelected,
      layerUp: () => dispatch({ type: "moveLayer", direction: "up" }),
      layerDown: () => dispatch({ type: "moveLayer", direction: "down" }),
      nudgeLeft: (e) => nudgeSelected(e.shiftKey ? -10 : -1, 0),
      nudgeRight: (e) => nudgeSelected(e.shiftKey ? 10 : 1, 0),
      nudgeUp: (e) => nudgeSelected(0, e.shiftKey ? -10 : -1),
      nudgeDown: (e) => nudgeSelected(0, e.shiftKey ? 10 : 1),
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (closeWidgetDialog) {
        if (e.key === "Escape") closeWidgetDialog();
        return;
      }

      const shortcut = resolveShortcutAction(e);
      if (!shortcut) return;
      if (shortcut !== "escape") e.preventDefault();
      actions[shortcut](e);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab,
    closeSidebar,
    closeWidgetDialog,
    deleteSelected,
    dispatch,
    keysOpen,
    nudgeSelected,
    selectedVertex,
    setKeysOpen,
    setPaused,
    setSelectedVertex,
    setUrlModalOpen,
    urlModalOpen,
  ]);
}
