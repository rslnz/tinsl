import type { KeyboardEvent, PointerEvent } from "react";
import { pixelBox } from "../../../shared/geometry/decoration-transform.js";
import { type PointShape, pointPosition } from "../../../shared/geometry/point-shape.js";
import type { Placement } from "../../../shared/scene/scene.js";
import { useEditDrag } from "../../ui/use-edit-drag.js";
import type { PlacementEditor } from "../shape-editor.js";
import { position, roundDelta } from "./coords.js";
import s from "./stage.module.css";

interface Props {
  item: Placement;
  point: PointShape;
  studio: Pick<PlacementEditor, "patch" | "canvasSize">;
  hover: boolean;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  origin: PointShape;
  moved: boolean;
}

const arrows = new Map<string, [number, number]>([
  ["ArrowRight", [1, 0]],
  ["ArrowLeft", [-1, 0]],
  ["ArrowDown", [0, 1]],
  ["ArrowUp", [0, -1]],
]);

export function PointHandle({ item, point, studio, hover }: Props) {
  const [, , w, h] = pixelBox(item.target.box, studio.canvasSize);
  const px = w ? 100 / w : 0;
  const py = h ? 100 / h : 0;
  const pos = pointPosition(item.target.box, point);
  const edit = useEditDrag<Drag>();

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return;

    event.stopPropagation();
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect?.width || !rect.height || !w || !h) return;

    edit.begin(event, {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      scaleX: studio.canvasSize.width / rect.width,
      scaleY: studio.canvasSize.height / rect.height,
      origin: point,
      moved: false,
    });
  }

  function move(event: PointerEvent<HTMLButtonElement>, finish = false) {
    const active = finish ? edit.take(event) : edit.active.current;
    if (active?.id !== event.pointerId) return;

    event.stopPropagation();
    const dx = event.clientX - active.x,
      dy = event.clientY - active.y;
    if (!active.moved && Math.hypot(dx, dy) < 2) return;

    active.moved = true;
    const pointShape = {
      ...active.origin,
      x: active.origin.x + roundDelta(dx * active.scaleX) * px,
      y: active.origin.y + roundDelta(dy * active.scaleY) * py,
    };

    studio.patch(item, { pointShape }, finish);
  }

  function stepPoint(e: KeyboardEvent<HTMLButtonElement>) {
    const delta = arrows.get(e.key);
    if (!delta || !w || !h) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const x = point.x + delta[0] * step * px,
      y = point.y + delta[1] * step * py;
    if (x !== point.x || y !== point.y) studio.patch(item, { pointShape: { ...point, x, y } });
  }

  const style = position(pos);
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
      onLostPointerCapture={edit.cancel}
      onPointerCancel={edit.cancel}
      onKeyDown={stepPoint}
    />
  );
}
