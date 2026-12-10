import { type PointerEvent, useRef, useState } from "react";
import type { Point2D } from "../../shared/index.js";
import type { DragPointer, DragState } from "./handle-drag.js";
import {
  groupTransformStarts,
  pathPointEdits,
  trackDragStarts,
  vertexDragStart,
} from "./handle-drag-start.js";
import { groupMoveUpdates, groupTransformUpdates, pathDragUpdates } from "./handle-drag-updates.js";
import type { HandlesOverlayProps } from "./handles-overlay.js";
import { useMarqueeDrag } from "./use-marquee-drag.js";

const DRAG_THRESHOLD_PX = 3;

export function useHandleDrag(props: HandlesOverlayProps) {
  const { onDragStateChange, onSelectTrack } = props;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [rotateAngleDeg, setRotateAngleDeg] = useState<number | null>(null);

  const pointerToNorm = (clientX: number, clientY: number): Point2D => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return [0.5, 0.5];
    return [(clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height];
  };

  const pointer = { svgRef, dragRef, pointerToNorm };
  const starts = trackDragStarts(props, pointer);
  const transforms = groupTransformStarts(props, pointer, setRotateAngleDeg);
  const points = pathPointEdits(props, pointer);
  const { applyPathDrag, applyCornerDrag } = pathDragUpdates(props, setGuides);
  const applyMoveDrag = groupMoveUpdates(props, setGuides);
  const { applyResizeDrag, applyRotateDrag } = groupTransformUpdates(props, setRotateAngleDeg);

  const checkThreshold = (drag: DragState, clientX: number, clientY: number): boolean => {
    if (drag.moved) return true;
    if (!drag.startClient) return true;
    const dist = Math.hypot(clientX - drag.startClient[0], clientY - drag.startClient[1]);
    if (dist < DRAG_THRESHOLD_PX) return false;
    drag.moved = true;
    if (drag.kind === "move" || drag.kind === "path") onDragStateChange?.(true);
    return true;
  };

  const { marquee, applyMarqueeDrag, finishMarquee, handleBackgroundPointerDown } = useMarqueeDrag(
    props,
    pointer,
    checkThreshold,
    points.appendPointAtPointer,
  );

  const events = dragEvents({
    pointer,
    checkThreshold,
    applyMarqueeDrag,
    finishMarquee,
    applyPathDrag,
    applyCornerDrag,
    applyMoveDrag,
    applyResizeDrag,
    applyRotateDrag,
    onSelectTrack,
    onDragStateChange,
    resetPreviews: () => {
      setGuides({ x: null, y: null });
      setRotateAngleDeg(null);
    },
  });

  return {
    svgRef,
    guides,
    marquee,
    rotateAngleDeg,
    startDrag: vertexDragStart(props, pointer),
    ...starts,
    ...transforms,
    ...points,
    ...events,
    handleBackgroundPointerDown,
  };
}

interface DragEvents {
  pointer: DragPointer;
  checkThreshold: (drag: DragState, clientX: number, clientY: number) => boolean;
  applyMarqueeDrag: ReturnType<typeof useMarqueeDrag>["applyMarqueeDrag"];
  finishMarquee: ReturnType<typeof useMarqueeDrag>["finishMarquee"];
  applyPathDrag: ReturnType<typeof pathDragUpdates>["applyPathDrag"];
  applyCornerDrag: ReturnType<typeof pathDragUpdates>["applyCornerDrag"];
  applyMoveDrag: ReturnType<typeof groupMoveUpdates>;
  applyResizeDrag: ReturnType<typeof groupTransformUpdates>["applyResizeDrag"];
  applyRotateDrag: ReturnType<typeof groupTransformUpdates>["applyRotateDrag"];
  onSelectTrack: HandlesOverlayProps["onSelectTrack"];
  onDragStateChange: HandlesOverlayProps["onDragStateChange"];
  resetPreviews: () => void;
}

function dragEvents({
  pointer: { dragRef, pointerToNorm },
  checkThreshold,
  applyMarqueeDrag,
  finishMarquee,
  applyPathDrag,
  applyCornerDrag,
  applyMoveDrag,
  applyResizeDrag,
  applyRotateDrag,
  onSelectTrack,
  onDragStateChange,
  resetPreviews,
}: DragEvents) {
  const applyDrag = (e: PointerEvent<SVGSVGElement>, record: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const [rawX, rawY] = pointerToNorm(e.clientX, e.clientY);
    switch (drag.kind) {
      case "marquee":
        applyMarqueeDrag(drag, e, rawX, rawY, record);
        return;
      case "move":
        if (checkThreshold(drag, e.clientX, e.clientY)) {
          applyMoveDrag(drag, rawX, rawY, e.altKey, record);
        }

        return;
      case "resize":
        applyResizeDrag(drag, rawX, rawY, e.shiftKey, record);
        return;
      case "rotate":
        applyRotateDrag(drag, rawX, rawY, e.shiftKey, record);
        return;
      case "path":
        if (checkThreshold(drag, e.clientX, e.clientY)) {
          applyPathDrag(drag, rawX, rawY, e.altKey, record);
        }

        return;
      case "corner":
        applyCornerDrag(drag, rawX, rawY, record);
        return;
    }
  };

  const endDrag = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (drag.kind === "marquee") {
      finishMarquee(drag, e);
      return;
    }

    if ((drag.kind === "move" || drag.kind === "path") && !drag.moved) {
      if (drag.clickAction) {
        onSelectTrack(drag.clickAction.trackId, drag.clickAction.kind === "toggle");
      }

      return;
    }

    // Re-attach briefly so applyDrag sees the drag record, then clear
    dragRef.current = drag;
    applyDrag(e, true);
    dragRef.current = null;
    resetPreviews();
    onDragStateChange?.(false);
  };

  return { applyDrag, endDrag };
}
