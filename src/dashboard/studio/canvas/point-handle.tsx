import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { type PointShape, pointPosition } from "../../../shared/geometry/point-shape.js";
import { H, type Placement, W } from "../../../shared/scene/scene.js";
import type { Studio } from "../use-studio.js";
import s from "./stage.module.css";

interface Props {
  item: Placement;
  point: PointShape;
  studio: Studio;
  hover: boolean;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  unitX: number;
  unitY: number;
  origin: PointShape;
  moved: boolean;
}

const arrows = new Map<string, [number, number]>([
  ["ArrowRight", [1, 0]],
  ["ArrowLeft", [-1, 0]],
  ["ArrowDown", [0, 1]],
  ["ArrowUp", [0, -1]],
]);

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

export function PointHandle({ item, point, studio, hover }: Props) {
  const [, , w, h] = item.target.box;
  const [x, y] = pointPosition(item.target.box, point);
  const drag = useRef<Drag | null>(null);

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.stopPropagation();
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect?.width || !rect.height || !w || !h) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      unitX: (100 * W) / (w * rect.width),
      unitY: (100 * H) / (h * rect.height),
      origin: point,
      moved: false,
    };
  }

  function move(event: PointerEvent<HTMLButtonElement>, finish = false) {
    const active = drag.current;
    if (
      !active ||
      active.id !== event.pointerId ||
      !event.currentTarget.hasPointerCapture(active.id)
    )
      return;
    event.stopPropagation();
    if (finish) drag.current = null;
    const dx = event.clientX - active.x,
      dy = event.clientY - active.y;
    if (!active.moved && Math.hypot(dx, dy) < 2) return;
    active.moved = true;
    const pointShape = {
      ...active.origin,
      x: clamp(active.origin.x + dx * active.unitX),
      y: clamp(active.origin.y + dy * active.unitY),
    };
    studio.patch(item, { pointShape }, finish);
  }

  function stepPoint(e: KeyboardEvent<HTMLButtonElement>) {
    const delta = arrows.get(e.key);
    if (!delta) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const x = clamp(point.x + delta[0] * step),
      y = clamp(point.y + delta[1] * step);
    if (x !== point.x || y !== point.y) studio.patch(item, { pointShape: { x, y } });
  }

  const style = { left: `${(x * 100) / W}%`, top: `${(y * 100) / H}%` };
  if (hover) return <span className={s.pointShape} style={style} aria-hidden="true" />;
  return (
    <button
      type="button"
      className={s.pointShape}
      style={style}
      aria-label="Move point"
      title="Drag to move · Shift+click the canvas to extend"
      onPointerDown={start}
      onPointerMove={(e) => move(e)}
      onPointerUp={(e) => move(e, true)}
      onLostPointerCapture={() => {
        if (drag.current?.moved) studio.discardPreview();
        drag.current = null;
      }}
      onKeyDown={stepPoint}
    />
  );
}
