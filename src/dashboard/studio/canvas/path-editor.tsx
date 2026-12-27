import type { PointerEvent } from "react";
import { type Curves, divide } from "../../../shared/geometry/bezier.js";
import { contourGeometry } from "../../../shared/geometry/contour.js";
import {
  endsMeet,
  joinPath,
  midpoint,
  movePath,
  pathVertices,
} from "../../../shared/geometry/path-edit.js";
import { H, type Placement, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { multiSelect } from "../../frame-selection.js";
import type { CornersControl } from "../inspector/corner-tools.js";
import { canvasDistancePx, deltaToCanvas, position } from "./coords.js";
import s from "./path-editor.module.css";
import { remapContour, remapContourCurves } from "./path-history.js";
import { useCapturedDrag } from "./raf-drag.js";

export interface PathPreview {
  curves?: Curves;
  points: Point2D[];
  closed: boolean;
}

interface Props {
  item: Placement;
  control: CornersControl;
  points: Point2D[];
  draft?: PathPreview;
  preview: (draft?: PathPreview) => void;
  commit: (points: Point2D[], closed?: boolean) => void;
}

interface Drag {
  pointerId: number;
  x: number;
  y: number;
  rect: DOMRect;
  index: number;
  points: Point2D[];
  inserted: boolean;
  moved: boolean;
  canSnap: boolean;
}

function dragPoints(state: Drag, event: PointerEvent, contain: boolean) {
  if (!state.moved || state.rect.width <= 0 || state.rect.height <= 0) return state.points;

  const [dx, dy] = deltaToCanvas(event.clientX - state.x, event.clientY - state.y, state.rect);
  const moved = movePath(state.points, state.index, Math.round(dx), Math.round(dy), contain);
  const point = moved[state.index];
  if (event.altKey || !point) return moved;

  for (const axis of [0, 1] as const) {
    const half = axis === 0 ? W / 2 : H / 2;
    const limit = (10 * half) / (axis === 0 ? state.rect.width : state.rect.height);
    const guides = [
      0,
      half,
      half * 2,
      ...state.points.filter((_, i) => i !== state.index).map((p) => p[axis]),
    ];
    const closest = guides.reduce((best, v) =>
      Math.abs(v - point[axis]) < Math.abs(best - point[axis]) ? v : best,
    );
    if (Math.abs(closest - point[axis]) <= limit) point[axis] = closest;
  }

  return moved;
}

function joinEnds(state: Drag, points: Point2D[], closed: boolean): Point2D[] | undefined {
  if (closed || !state.moved || state.rect.width <= 0 || state.rect.height <= 0) return;
  const a = points[0];
  const b = points.at(-1);
  if (!a || !b || points.length < 4 || (state.index !== 0 && state.index !== points.length - 1))
    return;
  if (canvasDistancePx(a, b, state.rect) > 12) {
    state.canSnap = true;
    return;
  }

  if (!state.canSnap) return;
  return joinPath(points, state.index === 0 ? "end" : "start");
}

function useDrag({ item, points, preview, commit, control }: Props) {
  const closed = !!item.closed;
  const contain = !!control.editor.limits;

  function draftOf(nextPoints: Point2D[], nextClosed: boolean): PathPreview {
    return {
      points: nextPoints,
      closed: nextClosed,
      curves: remapContourCurves(item.curves, points, nextPoints, closed, nextClosed),
    };
  }

  function stepDraft(state: Drag, event: PointerEvent) {
    const moved = dragPoints(state, event, contain);
    const joined = joinEnds(state, moved, closed);
    return { next: draftOf(joined ?? moved, closed || !!joined), joined: !!joined };
  }

  const drag = useCapturedDrag<Drag>({
    onMove(state, event, schedule) {
      if (Math.hypot(event.clientX - state.x, event.clientY - state.y) > 2) state.moved = true;
      if (!state.moved) return;
      const { next } = stepDraft(state, event);
      schedule.geometry(() => preview(next));
    },
    onEnd(state, event) {
      if (Math.hypot(event.clientX - state.x, event.clientY - state.y) > 2) state.moved = true;
      const { next, joined } = stepDraft(state, event);
      preview();
      if (!state.inserted && !state.moved) return control.choose(state.index);
      commit(next.points, next.closed);
      if (!joined) control.focus(state.index);
    },
    onCancel() {
      preview();
    },
  });

  function start(event: PointerEvent, index: number, insert?: Point2D) {
    if (multiSelect(event) && !insert) {
      if (event.isPrimary && event.button === 0) {
        event.stopPropagation();
        control.choose(index, true);
      }

      return;
    }

    drag.begin(event, (rect) => {
      const initial = points.slice();
      if (insert) {
        initial.splice(index, 0, insert);
        preview(draftOf(initial, closed));
      }

      return {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        rect,
        points: initial,
        index,
        inserted: !!insert,
        moved: false,
        canSnap: !endsMeet(initial),
      };
    });
  }

  return { root: drag.root, events: drag.events, start };
}

function endpoint(index: number, length: number) {
  if (index === 0) return "start";
  if (index === length - 1) return "end";
}

export function PathEditor(props: Props) {
  const { item, commit, control } = props;
  const itemClosed = !!item.closed;
  const { points, closed } = props.draft ?? { points: props.points, closed: itemClosed };
  const loop = pathVertices(points, closed);
  const remapped = remapContour(item, props.points, points, itemClosed, closed);
  const curves = props.draft && "curves" in props.draft ? props.draft.curves : remapped.curves;
  const geometry = contourGeometry(
    points,
    closed,
    item.rounding ?? 0,
    item.aspect ?? 1,
    remapped.corners,
    curves,
  );
  const curve = pathVertices(geometry.points, closed);
  const split = !closed && endsMeet(points);
  const { root, events, start } = useDrag(props);

  return (
    <div ref={root} className={s.editor} {...events}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {(!!item.rounding || !!remapped.corners) && (
          <polyline
            className={s.controls}
            points={loop.join(" ")}
            vectorEffect="non-scaling-stroke"
          />
        )}
        <polyline
          data-contour=""
          points={curve.join(" ")}
          vectorEffect="non-scaling-stroke"
          className={s.line}
        />
      </svg>
      {Array.from(points.entries(), ([index, point]) => {
        const to = loop[index + 1];
        if (!to) return null;
        const mid = divide(points, curves, index)?.mid ?? midpoint(point, to);
        return (
          <button
            key={`mid-${index}`}
            type="button"
            className={s.mid}
            style={position(mid)}
            aria-label={`Add point after ${index + 1}`}
            onPointerDown={(event) => start(event, index + 1, mid)}
            onClick={(event) => {
              if (!event.detail)
                commit([...points.slice(0, index + 1), mid, ...points.slice(index + 1)]);
            }}
          />
        );
      })}
      {Array.from(points.entries(), ([index, point]) => (
        <button
          key={`point-${index}`}
          type="button"
          className={s.point}
          {...control.editor.partEvents(index)}
          aria-pressed={props.control.chosen.includes(index)}
          onClick={(event) => {
            if (event.detail === 0) props.control.choose(index, multiSelect(event));
          }}
          data-end={split ? endpoint(index, points.length) : undefined}
          style={position(point)}
          aria-label={`Path point ${index + 1}`}
          onPointerDown={(event) => start(event, index)}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            props.control.remove(index);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Backspace" && event.key !== "Delete") return;
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            event.preventDefault();
            props.control.remove(index);
          }}
        />
      ))}
    </div>
  );
}
