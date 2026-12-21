import { type PointerEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { removeCutoutVertices } from "../../../shared/geometry/cutouts.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { isPointEditing, selectContour } from "../../frame-selection.js";
import { completeCutout, cutoutEditor } from "../cutout-editor.js";
import { canUseShortcut } from "../editor-controls.js";
import type { PathPreview } from "./path-editor.js";
import type { CanvasPointer, StageProps } from "./stage.js";

function cutoutKey(studio: StageProps["studio"], e: KeyboardEvent) {
  const focus = studio.cutout;
  if (!focus) return;
  if (e.key === "Escape") {
    e.preventDefault();
    studio.setPreviewRotation(undefined);
    studio.showCutout(focus.vertices ? { ...focus, vertices: undefined } : null);
    return;
  }

  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Enter" && focus.draft) {
    if (e.target instanceof Element && e.target.closest('button, a, [role="button"]')) return;
    e.preventDefault();
    completeCutout(studio);
    return;
  }

  if (!["Backspace", "Delete"].includes(e.key)) return;
  e.preventDefault();
  deleteCutoutPoints(studio);
}

function deleteCutoutPoints(studio: StageProps["studio"]) {
  const focus = studio.cutout;
  if (!focus) return;
  if (focus.draft) {
    studio.showCutout({ ...focus, draft: focus.draft.slice(0, -1) });
    return;
  }

  const model = cutoutEditor(studio);
  if (!model || !focus.vertices?.length) return;
  const result = removeCutoutVertices(model.world, focus.vertices);
  if (!result) return;
  model.save(model.convert(result.cut));
  studio.showCutout({ ...focus, vertices: [result.index] });
}

function useCanvasKeys(
  props: StageProps,
  picker: CanvasPointer["picker"],
  cursorRef: { current: Point2D | null },
  abort: () => boolean,
) {
  const { cancel } = props;
  const { menu, matches } = picker;

  const canCycle = () => cursorRef.current && matches.length > 1;

  // Escape cancels a drag or context menu before it can navigate back a screen.
  const cancelInteraction = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
    if (!menu && !abort()) return;
    picker.dismiss();
    event.preventDefault();
  });

  function enterContour(e: KeyboardEvent) {
    const { selected, studio } = props;
    if (e.code !== "KeyC" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (!selected?.points || selected.hidden || menu || isPointEditing(studio.selection)) return;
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

  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || (!menu && !canUseShortcut(e))) return;

    if (props.studio.cutout?.editing) return cutoutKey(props.studio, e);
    if (e.key === "Escape") {
      picker.dismiss();
      if (props.studio.selection) props.studio.select(null);
      else cancel();
      return;
    }

    enterContour(e);
    switchCandidate(e);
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
