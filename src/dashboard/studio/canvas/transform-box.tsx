import { type PointerEvent, useRef } from "react";
import { clampDelta, contourLimits } from "../../../shared/geometry/contain.js";
import { orientedFrame, resizeOriented } from "../../../shared/geometry/oriented-frame.js";
import { movePath, pathVertices } from "../../../shared/geometry/path-edit.js";
import { resizeShape, rotateTo, shapeExtent } from "../../../shared/geometry/transform-path.js";
import {
  bounds,
  closedPath,
  custom,
  H,
  type Placement,
  pathOf,
  W,
} from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { IconRotateCw } from "../../ui/icons.js";
import type { Studio } from "../use-studio.js";
import s from "./geometry.module.css";
import type { PathPreview } from "./path-editor.js";
import { zoneAt } from "./zone-editor.js";

type Grip = "move" | "rotate" | number | Point2D;
interface Drag {
  pointerId: number;
  grip: Grip;
  x: number;
  y: number;
  rect: DOMRect;
  moved: boolean;
  onPath: boolean;
}
interface Props {
  studio: Studio;
  item: Placement;
  points: Point2D[];
  draft?: PathPreview;
  preview: (draft?: PathPreview) => void;
  select: (p: Point2D, e: PointerEvent, onPath: boolean) => void;
  contourClick: (e: PointerEvent) => boolean;
  outset?: boolean;
  canMove?: boolean;
}
const handles: Point2D[] = [
  [0, 0],
  [0.5, 0],
  [1, 0],
  [1, 0.5],
  [1, 1],
  [0.5, 1],
  [0, 1],
  [0, 0.5],
];
export function position([x, y]: Point2D) {
  return { left: `${(100 * x) / W}%`, top: `${(100 * y) / H}%` };
}

function applyTransform(
  { item, points, studio }: Props,
  grip: Exclude<Grip, "rotate">,
  dx: number,
  dy: number,
  alt: boolean,
  shift: boolean,
  contain: boolean,
): Partial<Placement> & { points: Point2D[] } {
  if (Array.isArray(grip)) {
    if (item.rotation)
      return resizeOriented(item, studio.canvasSize, grip, [dx, dy], alt, shift, contain);
    return resizeShape(points, item.curves, grip, dx, dy, alt, shift, item.closed, contain);
  }

  return {
    points: movePath(
      shapeExtent(points, item.curves, item.closed),
      grip === "move" ? null : grip,
      Math.round(dx),
      Math.round(dy),
      contain,
    ).slice(0, points.length),
    curves: item.curves,
  };
}

function transform(
  props: Props,
  d: Drag,
  event: PointerEvent,
): Partial<Placement> & { points: Point2D[] } {
  const { item, studio } = props;
  const { grip, x, y, rect } = d;
  const dx = ((event.clientX - x) * W) / rect.width,
    dy = ((event.clientY - y) * H) / rect.height;
  const contain = Boolean(
    (studio.layout && !studio.layout.auto && studio.layout.contain) ||
      (!studio.layout && item.contain),
  );
  const limits = contain
    ? contourLimits(
        item,
        studio.project,
        studio.canvasSize,
        studio.layout ? undefined : item.target.box,
      )
    : undefined;

  if (grip === "rotate") {
    const [cx0, cy0] = orientedFrame(item, studio.canvasSize).at([0.5, 0.5]);
    const cx = rect.left + (rect.width * cx0) / W,
      cy = rect.top + (rect.height * cy0) / H;
    const radians = Math.atan2(event.clientY - cy, event.clientX - cx) - Math.atan2(y - cy, x - cx);
    const startAngle = item.rotation ?? 0;
    const step = event.shiftKey ? 15 : 1;
    const target = Math.round((startAngle + (radians * 180) / Math.PI) / step) * step;
    return limits ? limits.rotate(target) : rotateTo(item, studio.canvasSize, target);
  }

  const run = (mx: number, my: number) =>
    applyTransform(props, grip, mx, my, event.altKey, event.shiftKey, contain);
  if (!limits?.fits({})) return run(dx, dy);

  const coupled = Array.isArray(grip) && Boolean(event.shiftKey || item.lockRatio || item.rotation);
  return clampDelta(dx, dy, coupled, run, limits.fits);
}

function useTransform(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const { studio, item, preview, select } = props;

  function click({ x, y, rect, grip, onPath }: Drag, e: PointerEvent) {
    if (grip !== "move" || props.contourClick(e) || studio.selection?.edit === "contour") return;
    select([((x - rect.left) * W) / rect.width, ((y - rect.top) * H) / rect.height], e, onPath);
  }

  function start(event: PointerEvent, grip: Grip, onPath = false) {
    if (!root.current || drag.current || !event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    drag.current = {
      pointerId: event.pointerId,
      grip,
      onPath,
      rect: root.current.getBoundingClientRect(),
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
    root.current.setPointerCapture(event.pointerId);
  }

  function applyDrag(d: Drag, e: PointerEvent, finish: boolean) {
    const next = transform(props, d, e);
    studio.setPreviewRotation(finish ? undefined : next.rotation);
    if (!finish) return preview({ ...next, closed: !!item.closed });
    preview();
    save(next);
  }

  function move(e: PointerEvent, finish = false) {
    if (drag.current?.pointerId !== e.pointerId) return;
    const d = drag.current;
    e.stopPropagation();
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 2) d.moved = true;

    if (finish) drag.current = null;
    if (!d.moved) return finish ? click(d, e) : undefined;
    if (d.grip === "move" && props.canMove === false) return;

    applyDrag(d, e, finish);
  }

  function save(next: ReturnType<typeof transform>) {
    const patch = item.points ? next : { ...next, closed: closedPath(item) };
    if (!studio.layout && custom(item.target))
      studio.patch(item, { ...patch, target: { ...item.target, box: bounds(next.points) } });
    else studio.patch(item, patch);
  }

  function reset(event: PointerEvent) {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (drag.current) {
      drag.current = null;
      studio.setPreviewRotation(undefined);
      preview();
    }
  }

  return { root, start, move, reset };
}

export function TransformBox(props: Props) {
  const { item, draft, outset = false } = props;
  const points = draft?.points ?? props.points;
  const curve = pathVertices(pathOf({ ...item, ...draft }), item.closed);
  const frame = orientedFrame({ ...item, ...draft }, props.studio.canvasSize);
  const top = frame.at([0.5, 0]);
  const pad = outset ? 16 : 0;
  const baseOffset = top[0] < 65 || top[0] > W - 65 || top[1] < 60 || top[1] > H - 60 ? -30 : 30;
  const offset = baseOffset > 0 ? baseOffset + pad : baseOffset;
  const cursorStep = Math.round(frame.degrees / 45);
  const line = points.length === 2 && !item.curves;
  const { root, start, move, reset } = useTransform(props);

  function hover(e: PointerEvent) {
    const { studio } = props;
    const rect = root.current?.getBoundingClientRect();
    if (outset || !studio.style?.dividers || !rect || e.buttons) return;
    const point: Point2D = [
      ((e.clientX - rect.left) * W) / rect.width,
      ((e.clientY - rect.top) * H) / rect.height,
    ];
    studio.setHoveredPart(zoneAt(item, studio.style, studio.canvasSize, point) ?? null);
  }

  function grip(p: Point2D, kind: Grip, label: string, cursor: string) {
    const [a, b] = Array.isArray(kind) ? kind : [0.5, 0.5];
    const lx = (a - 0.5) * 2;
    const ly = (b - 0.5) * 2;
    const ox = (lx * frame.c - ly * frame.s) * pad;
    const oy = (lx * frame.s + ly * frame.c) * pad;
    const pos = pad
      ? {
          left: `calc(${(100 * p[0]) / W}% + ${ox.toFixed(1)}px)`,
          top: `calc(${(100 * p[1]) / H}% + ${oy.toFixed(1)}px)`,
        }
      : position(p);

    return (
      <button
        type="button"
        key={label}
        aria-label={label}
        className={s.handle}
        style={{
          ...pos,
          cursor,
          transform: `translate(-50%,-50%) rotate(${line ? 0 : frame.degrees}deg)`,
        }}
        onPointerDown={(e) => start(e, kind)}
      />
    );
  }

  return (
    <div
      className={s.overlay}
      data-transform=""
      data-fixed={props.canMove === false ? "" : undefined}
      ref={root}
      onPointerMove={(e) => move(e)}
      onPointerUp={(e) => move(e, true)}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
    >
      <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {!line && (
          <polygon
            className={s.moveArea}
            onPointerDown={(e) => start(e, "move")}
            points={[0, 2, 4, 6].map((i) => frame.at(handles[i] ?? [0, 0])).join(" ")}
            vectorEffect="non-scaling-stroke"
            stroke={outset ? "transparent" : "var(--accent-text)"}
            strokeWidth={outset ? (pad + 5) * 2 : undefined}
            strokeLinejoin="miter"
            opacity=".55"
          />
        )}
        {!outset && (
          <>
            <polyline data-contour="" className={s.outline} points={curve.join(" ")} />
            <polyline
              className={s.hit}
              points={curve.join(" ")}
              onPointerMove={hover}
              onPointerLeave={() => props.studio.setHoveredPart(null)}
              onPointerDown={(e) => start(e, "move", true)}
            >
              <title>
                {props.canMove === false
                  ? "Double-click to edit contour"
                  : "Drag to move · Double-click to edit contour"}
              </title>
            </polyline>
          </>
        )}
      </svg>
      {line
        ? points.map((p, i) => grip(p, i, i ? "Line end" : "Line start", "grab"))
        : handles.map(([a, b], i) =>
            grip(
              frame.at([a, b]),
              [a, b],
              `Resize ${["top left", "top", "top right", "right", "bottom right", "bottom", "bottom left", "left"][i]}`,
              ["nwse-resize", "ns-resize", "nesw-resize", "ew-resize"][(i + cursorStep + 4) % 4] ??
                "grab",
            ),
          )}
      {!line && (
        <button
          type="button"
          className={`${s.handle} ${s.rotate}`}
          title="Rotate"
          aria-label="Rotate"
          style={{
            left: `calc(${(100 * top[0]) / W}% + ${frame.s * offset}px)`,
            top: `calc(${(100 * top[1]) / H}% - ${frame.c * offset}px)`,
          }}
          onPointerDown={(e) => start(e, "rotate")}
        >
          <IconRotateCw />
        </button>
      )}
    </div>
  );
}
