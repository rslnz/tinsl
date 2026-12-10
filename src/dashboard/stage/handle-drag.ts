import type { RefObject } from "react";
import type { Point2D } from "../../shared/index.js";
import type { HandlesOverlayProps } from "./handles-overlay.js";
import type { AxisSnapLock, MoveGroupSnapshot, ResizeHandle } from "./stage-geometry.js";

export interface DragState {
  pointerId: number;
  trackId: string;
  kind: "path" | "corner" | "move" | "resize" | "rotate" | "marquee";
  index: number;
  startNorm?: Point2D;
  startClient?: Point2D;
  startPt?: Point2D;
  startAngle?: number;
  moved?: boolean;
  hasMovedX?: boolean;
  hasMovedY?: boolean;
  snapLockX?: AxisSnapLock | null;
  snapLockY?: AxisSnapLock | null;
  snapGuideX?: number | null;
  snapGuideY?: number | null;
  additive?: boolean;
  clickAction?: { kind: "focus" | "toggle"; trackId: string };
  moveSnapshot?: MoveGroupSnapshot;
  resizeHandle?: ResizeHandle;
}

export type DragSurface = Pick<HandlesOverlayProps, "tracks" | "frameW" | "frameH">;

export interface DragPointer {
  svgRef: RefObject<SVGSVGElement | null>;
  dragRef: RefObject<DragState | null>;
  pointerToNorm: (clientX: number, clientY: number) => Point2D;
}
