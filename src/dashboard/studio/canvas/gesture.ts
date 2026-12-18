import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { Point2D } from "../../../shared/widget/schema.js";
import { selectContour } from "../../frame-selection.js";
import { canUseShortcut } from "../editor-controls.js";
import type { PathPreview } from "./path-editor.js";
import type { CanvasPointer, StageProps } from "./stage.js";

function useCanvasKeys(
  props: StageProps,
  picker: CanvasPointer["picker"],
  cursorRef: { current: Point2D | null },
  abort: () => boolean,
) {
  const { cancel } = props;
  const { menu, matches } = picker;

  const canCycle = () => cursorRef.current && matches.length > 1;

  function dismiss() {
    picker.dismiss();
    if (menu || abort()) return;
    if (props.studio.selection) props.studio.select(null);
    else cancel();
  }

  function enterContour(e: KeyboardEvent) {
    const { selected, studio } = props;
    if (e.code !== "KeyC" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (!selected?.points || selected.hidden || menu || studio.selection?.edit === "contour")
      return;
    e.preventDefault();
    if (abort()) return;
    picker.dismiss();
    studio.select(selectContour(selected.id));
  }

  function switchCandidate(e: KeyboardEvent) {
    if (
      !canCycle() ||
      e.key !== "Tab" ||
      (e.target !== document.body &&
        !(e.target instanceof Element && e.target.closest('[role="application"]')))
    )
      return;

    e.preventDefault();
    picker.cycle((picker.index + (e.shiftKey ? -1 : 1) + matches.length) % matches.length);
  }

  const latest = useRef<(e: KeyboardEvent) => void>(undefined);
  latest.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || (!menu && !canUseShortcut(e))) return;

    if (e.key === "Escape") {
      dismiss();
      return;
    }

    enterContour(e);
    switchCandidate(e);
  };

  useEffect(() => {
    const keys = (e: KeyboardEvent) => latest.current?.(e);
    window.addEventListener("keydown", keys);

    return () => window.removeEventListener("keydown", keys);
  }, []);
}

export function useCanvasGesture(props: StageProps, pointer: CanvasPointer) {
  const { studio } = props;
  const [preview, showPath] = useState<PathPreview>();
  const capture = useRef<{ node: Element; id: number } | null>(null);

  function abort() {
    const held = capture.current;
    capture.current = null;
    if (!held?.node.hasPointerCapture(held.id)) return false;
    held.node.releasePointerCapture(held.id);

    pointer.drag(null);
    showPath(undefined);
    studio.setPreviewRotation(undefined);
    studio.discardPreview();
    return true;
  }

  useCanvasKeys(props, pointer.picker, pointer.cursorRef, abort);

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
      onPointerCancel: abort,
    },
  };
}
