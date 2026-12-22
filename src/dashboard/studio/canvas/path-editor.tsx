import { type PointerEvent, useRef } from "react";
import {
  type Curves,
  divide,
  refreshSmoothCurves,
  remapCurves,
} from "../../../shared/geometry/bezier.js";
import { contourGeometry } from "../../../shared/geometry/contour.js";
import { type Corners, remapCorners } from "../../../shared/geometry/corners.js";
import {
  endsMeet,
  joinPath,
  midpoint,
  movePath,
  pathVertices,
} from "../../../shared/geometry/path-edit.js";
import { type Box, H, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { multiSelect } from "../../frame-selection.js";
import type { CornersControl } from "../inspector/corner-tools.js";
import type { Studio } from "../use-studio.js";
import s from "./path-editor.module.css";
import { position } from "./transform-box.js";

export interface PathPreview {
  curves?: Curves;
  points: Point2D[];
  closed: boolean;
}

interface Props {
  curves?: Curves;
  control: CornersControl;
  corners?: Corners;
  rounding?: number;
  aspect?: number;
  closed: boolean;
  studio: Studio;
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

function dragPoints(state: Drag, event: PointerEvent, contain: boolean, limitBox?: Box) {
  if (!state.moved) return state.points;

  const dx = Math.round(((event.clientX - state.x) * W) / state.rect.width);
  const dy = Math.round(((event.clientY - state.y) * H) / state.rect.height);

  const moved = movePath(state.points, state.index, dx, dy, contain);
  const clampPoint = (p: Point2D) => {
    if (!limitBox) return;
    p[0] = Math.max(limitBox[0], Math.min(limitBox[0] + limitBox[2], p[0]));
    p[1] = Math.max(limitBox[1], Math.min(limitBox[1] + limitBox[3], p[1]));
  };

  const point = moved[state.index];
  if (point) clampPoint(point);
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

  clampPoint(point);

  return moved;
}

function joinEnds(state: Drag, points: Point2D[], closed: boolean): Point2D[] | undefined {
  if (closed || !state.moved) return;
  const a = points[0],
    b = points.at(-1);
  if (!a || !b || points.length < 4 || (state.index !== 0 && state.index !== points.length - 1))
    return;
  const distance = Math.hypot(
    ((a[0] - b[0]) * state.rect.width) / W,
    ((a[1] - b[1]) * state.rect.height) / H,
  );
  if (distance > 12) {
    state.canSnap = true;
    return;
  }

  if (!state.canSnap) return;
  return joinPath(points, state.index === 0 ? "end" : "start");
}

function useDrag({ points, curves, preview, commit, closed, control, studio }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const contain = Boolean(
    (studio.layout && !studio.layout.auto && studio.layout.contain) ||
      (!studio.layout && studio.item?.contain),
  );
  const limitBox = !studio.layout && studio.item?.contain ? studio.item.target.box : undefined;

  function draftOf(nextPoints: Point2D[], nextClosed: boolean): PathPreview {
    const nextCurves = refreshSmoothCurves(
      remapCurves(curves, points, nextPoints, closed, nextClosed !== closed),
      nextPoints,
      nextClosed,
    );
    return { points: nextPoints, closed: nextClosed, curves: nextCurves };
  }

  function start(event: PointerEvent, index: number, insert?: Point2D) {
    const node = root.current;
    if (!node || drag.current || !event.isPrimary || event.button !== 0) return;
    if (multiSelect(event) && !insert) {
      event.stopPropagation();
      control.choose(index, true);
      return;
    }

    event.stopPropagation();

    const initial = points.slice();
    if (insert) {
      initial.splice(index, 0, insert);
      preview(draftOf(initial, closed));
    }

    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rect: node.getBoundingClientRect(),
      points: initial,
      index,
      inserted: !!insert,
      moved: false,
      canSnap: !endsMeet(initial),
    };
    node.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent, finish = false) {
    event.stopPropagation();
    if (drag.current?.pointerId !== event.pointerId) return;
    const state = drag.current;
    if (!state) return;

    const { x, y } = state;
    if (Math.hypot(event.clientX - x, event.clientY - y) > 2) state.moved = true;
    if (!state.moved && !finish) return;

    const moved = dragPoints(state, event, contain, limitBox);
    const joined = joinEnds(state, moved, closed);
    const next = draftOf(joined ?? moved, closed || !!joined);
    if (!finish) return preview(next);

    drag.current = null;
    preview();
    finishPoint(state, next, !!joined);
  }

  function finishPoint(state: Drag, next: PathPreview, joined: boolean) {
    if (!state.inserted && !state.moved) return control.choose(state.index);
    commit(next.points, next.closed);
    if (!joined) control.focus(state.index);
  }

  function reset(event: PointerEvent) {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (!drag.current) return;
    drag.current = null;
    preview();
  }

  return { root, start, move, reset };
}

function endpoint(index: number, length: number) {
  if (index === 0) return "start";
  if (index === length - 1) return "end";
}

export function PathEditor(props: Props) {
  const { commit, studio } = props;
  const { points, closed } = props.draft ?? props;
  const loop = pathVertices(points, closed);
  const corners = remapCorners(props.corners, props.points, points, {
    closed: props.closed,
    rounding: props.rounding,
    seam: props.closed !== closed,
  });
  const curves = refreshSmoothCurves(
    remapCurves(props.curves, props.points, points, props.closed, closed !== props.closed),
    points,
    closed,
  );
  const geometry = contourGeometry(
    points,
    closed,
    props.rounding ?? 0,
    props.aspect ?? 1,
    corners,
    curves,
  );
  const curve = pathVertices(geometry.points, closed);
  const split = !closed && endsMeet(points);
  const { root, start, move, reset } = useDrag(props);

  return (
    <div
      ref={root}
      className={s.editor}
      onPointerMove={(event) => move(event)}
      onPointerUp={(event) => move(event, true)}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {(!!props.rounding || !!corners) && (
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
          {...studio.partEvents(index)}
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
            if (studio.cutout?.editing && props.control.chosen.includes(index)) return;
            event.preventDefault();
            props.control.remove(index);
          }}
        />
      ))}
    </div>
  );
}
