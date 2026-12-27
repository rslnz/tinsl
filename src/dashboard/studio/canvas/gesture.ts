import { type PointerEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { isEmptyShape, isItemHidden, type Placement } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { canUseShortcut } from "../editor-controls.js";
import type { Studio } from "../use-studio.js";
import { availableModes, modeForKey, toggleMode } from "./mode-bar.js";
import type { PathPreview } from "./path-editor.js";
import type { CanvasPointer } from "./stage.js";

function tryModeKey(
  e: KeyboardEvent,
  studio: Studio,
  picker: CanvasPointer["picker"],
  abort: () => boolean,
) {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || picker.menu) return;
  const next = modeForKey(e.code);
  const { item, style } = studio;
  if (!next || !item || !style || isItemHidden(item, studio.project)) return;
  if (!availableModes(studio, item, style).includes(next)) return;

  e.preventDefault();
  if (abort()) return;
  picker.dismiss();
  toggleMode(studio, item, style, next);
}

function nextVisibleItem(visible: Placement[], selectedId: string | undefined, delta: number) {
  const idx = visible.findIndex((entry) => entry.id === selectedId);
  const nextIndex =
    idx < 0
      ? delta > 0
        ? 0
        : visible.length - 1
      : (idx + delta + visible.length) % visible.length;

  return visible[nextIndex];
}

function stepDecoration(
  e: KeyboardEvent,
  studio: Studio,
  pickItems: Placement[],
  picker: CanvasPointer["picker"],
  abort: () => boolean,
) {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || picker.menu) return;
  const delta = e.code === "BracketLeft" ? -1 : e.code === "BracketRight" ? 1 : 0;
  if (!delta) return;

  if (picker.stack.length > 1 && picker.selectedIndex >= 0) {
    e.preventDefault();
    if (!abort()) picker.step(delta);
    return;
  }

  const visible = pickItems.filter((entry) => !isEmptyShape(entry));
  const next = visible.length ? nextVisibleItem(visible, studio.item?.id, delta) : undefined;
  if (!next || next.id === studio.item?.id) return;
  e.preventDefault();
  if (!abort()) studio.focus(next.id);
}

function useCanvasKeys(
  studio: Studio,
  pickItems: Placement[],
  picker: CanvasPointer["picker"],
  cursorRef: { current: Point2D | null },
  abort: () => boolean,
) {
  const { menu, matches } = picker;

  // Escape cancels a drag or context menu before it can navigate back a screen.
  const cancelInteraction = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
    if (!menu && !abort()) return;
    picker.dismiss();
    event.preventDefault();
  });

  function switchCandidate(e: KeyboardEvent) {
    if (
      menu ||
      studio.selection ||
      !cursorRef.current ||
      matches.length < 2 ||
      e.key !== "Tab" ||
      (e.target !== document.body &&
        !(e.target instanceof Element && e.target.closest('[role="application"]')))
    )
      return;

    e.preventDefault();
    picker.cycle((picker.index + (e.shiftKey ? -1 : 1) + matches.length) % matches.length);
  }

  function handleEscape(e: KeyboardEvent) {
    if (studio.cutout?.editing) return;
    if (menu || studio.selection) e.preventDefault();
    picker.dismiss();
    if (studio.selection) studio.select(null);
    else studio.cancel();
  }

  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || (!menu && !canUseShortcut(e)) || studio.cutout?.draft) return;
    if (e.key === "Escape") return handleEscape(e);

    tryModeKey(e, studio, picker, abort);
    if (!studio.cutout?.editing) {
      stepDecoration(e, studio, pickItems, picker, abort);
      switchCandidate(e);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", cancelInteraction, true);
    window.addEventListener("keydown", keys);

    return () => {
      window.removeEventListener("keydown", cancelInteraction, true);
      window.removeEventListener("keydown", keys);
    };
  }, []);
}

export function useCanvasGesture(
  studio: Studio,
  pickItems: Placement[],
  pointer: CanvasPointer,
  extraAbort?: () => boolean,
) {
  const [preview, showPath] = useState<PathPreview>();
  const capture = useRef<{ node: Element; id: number } | null>(null);

  function abort() {
    const cancelledExtra = extraAbort?.() ?? false;
    const held = capture.current;
    capture.current = null;
    if (!held?.node.hasPointerCapture(held.id)) return cancelledExtra;
    held.node.releasePointerCapture(held.id);

    pointer.resetPress();
    showPath(undefined);
    studio.setPreviewRotation(undefined);
    studio.history.discardPreview();
    return true;
  }

  useCanvasKeys(studio, pickItems, pointer.picker, pointer.cursorRef, abort);

  return {
    preview,
    showPath,
    events: {
      onGotPointerCapture(e: PointerEvent) {
        if (e.isPrimary && e.target instanceof Element)
          capture.current = { node: e.target, id: e.pointerId };
      },
      onPointerUpCapture(e: PointerEvent) {
        if (capture.current?.id === e.pointerId) capture.current = null;
      },
      onPointerCancel(e: PointerEvent) {
        if (capture.current?.id === e.pointerId) abort();
      },
    },
  };
}
