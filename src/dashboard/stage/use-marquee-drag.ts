import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { Point2D } from "../../shared/index.js";
import type { DragPointer, DragState, DragSurface } from "./handle-drag.js";
import type { HandlesOverlayProps } from "./handles-overlay.js";
import { findTracksInRect, type GroupBounds } from "./stage-geometry.js";

type Selection = Pick<
  HandlesOverlayProps,
  | "selectedTrackIds"
  | "selectedVertex"
  | "viewportRef"
  | "onSelectVertex"
  | "onSelectTracks"
  | "onClearSelection"
>;

const buildMarqueeRect = (start: Point2D, rawX: number, rawY: number): GroupBounds => ({
  minX: Math.min(start[0], rawX),
  maxX: Math.max(start[0], rawX),
  minY: Math.min(start[1], rawY),
  maxY: Math.max(start[1], rawY),
});

export function useMarqueeDrag(
  {
    tracks,
    frameW,
    frameH,
    selectedTrackIds,
    selectedVertex,
    viewportRef,
    onSelectVertex,
    onSelectTracks,
    onClearSelection,
  }: DragSurface & Selection,
  { svgRef, dragRef, pointerToNorm }: DragPointer,
  checkThreshold: (drag: DragState, clientX: number, clientY: number) => boolean,
  appendPointAtPointer: (event: PointerEvent<SVGSVGElement>) => boolean,
) {
  const [marquee, setMarquee] = useState<GroupBounds | null>(null);

  const applyMarqueeDrag = (
    drag: DragState,
    e: PointerEvent<SVGSVGElement>,
    rawX: number,
    rawY: number,
    record: boolean,
  ) => {
    if (!drag.startNorm || record) return;
    if (checkThreshold(drag, e.clientX, e.clientY)) {
      setMarquee(buildMarqueeRect(drag.startNorm, rawX, rawY));
    }
  };

  const startMarquee = (pointerId: number, clientX: number, clientY: number, additive: boolean) => {
    svgRef.current?.setPointerCapture(pointerId);
    dragRef.current = {
      pointerId,
      trackId: "",
      kind: "marquee",
      index: -1,
      startNorm: pointerToNorm(clientX, clientY),
      startClient: [clientX, clientY],
      moved: false,
      additive,
    };
  };

  const handleBackgroundPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || appendPointAtPointer(e)) return;
    startMarquee(e.pointerId, e.clientX, e.clientY, e.metaKey || e.ctrlKey || e.shiftKey);
  };

  const startMarqueeRef = useRef(startMarquee);
  startMarqueeRef.current = startMarquee;

  // Allow starting marquee selection in the dark viewport margin outside the OBS frame
  useEffect(() => {
    const el = viewportRef?.current;
    if (!el) return;
    const onViewportDown = (e: globalThis.PointerEvent) => {
      if (e.target !== el || e.button !== 0) return;
      startMarqueeRef.current(
        e.pointerId,
        e.clientX,
        e.clientY,
        e.metaKey || e.ctrlKey || e.shiftKey,
      );
    };

    el.addEventListener("pointerdown", onViewportDown);
    return () => el.removeEventListener("pointerdown", onViewportDown);
  }, [viewportRef]);

  const finishMarquee = (drag: DragState, e: PointerEvent<SVGSVGElement>) => {
    setMarquee(null);
    if (drag.moved && drag.startNorm) {
      const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
      const hitIds = findTracksInRect(
        tracks,
        buildMarqueeRect(drag.startNorm, rawX, rawY),
        frameW,
        frameH,
      );
      if (selectedVertex) onSelectVertex(null);
      if (hitIds.length > 0 || !drag.additive) onSelectTracks(hitIds, drag.additive);
      return;
    }

    if (selectedVertex) {
      onSelectVertex(null);
      return;
    }

    if (selectedTrackIds.length > 0) onClearSelection();
  };

  return { marquee, applyMarqueeDrag, finishMarquee, handleBackgroundPointerDown };
}
