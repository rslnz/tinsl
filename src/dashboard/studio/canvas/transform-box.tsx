import type { PointerEvent } from "react";
import { clampDelta, type contourLimits } from "../../../shared/geometry/contain.js";
import { orientedFrame, resizeOriented } from "../../../shared/geometry/oriented-frame.js";
import { pathVertices } from "../../../shared/geometry/path-edit.js";
import { resizeShape, rotateTo } from "../../../shared/geometry/transform-path.js";
import { closedPath, H, type Placement, pathOf, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { IconRotateCw } from "../../ui/icons.js";
import { dragLimits, type ShapeEditor } from "../shape-editor.js";
import { clientToCanvas, deltaToCanvas, position } from "./coords.js";
import s from "./geometry.module.css";
import type { PathPreview } from "./path-editor.js";
import { useCapturedDrag } from "./raf-drag.js";
import { createMoveTransform } from "./stage-preview.js";

type Grip = "move" | "rotate" | number | Point2D;
type ShapePatch = Partial<Placement> & { points: Point2D[] };

interface Drag {
  pointerId: number;
  grip: Grip;
  x: number;
  y: number;
  rect: DOMRect;
  moved: boolean;
  onPath: boolean;
  contain: boolean;
  limits?: ReturnType<typeof contourLimits>;
  fitsInitial: boolean;
  moveAt?: (dx: number, dy: number) => ShapePatch;
}

interface Props {
  editor: ShapeEditor;
  item: Placement;
  points: Point2D[];
  draft?: PathPreview;
  preview: (draft?: PathPreview) => void;
  select: (p: Point2D, e: PointerEvent, onPath: boolean) => void;
  outset?: boolean;
}

const HANDLES: readonly Point2D[] = [
  [0, 0],
  [0.5, 0],
  [1, 0],
  [1, 0.5],
  [1, 1],
  [0.5, 1],
  [0, 1],
  [0, 0.5],
];

const RESIZE_LABELS = [
  "top left",
  "top",
  "top right",
  "right",
  "bottom right",
  "bottom",
  "bottom left",
  "left",
] as const;

const RESIZE_CURSORS = ["nwse-resize", "ns-resize", "nesw-resize", "ew-resize"] as const;

function transform(props: Props, d: Drag, event: PointerEvent): ShapePatch {
  const { item, editor, points } = props;
  const { grip, x, y, rect, contain, limits, fitsInitial, moveAt } = d;
  if (rect.width <= 0 || rect.height <= 0) return { points, curves: item.curves };
  const [dx, dy] = deltaToCanvas(event.clientX - x, event.clientY - y, rect);

  if (grip === "rotate") {
    const [cx0, cy0] = orientedFrame(item, editor.canvasSize).at([0.5, 0.5]);
    const cx = rect.left + (rect.width * cx0) / W;
    const cy = rect.top + (rect.height * cy0) / H;
    const radians = Math.atan2(event.clientY - cy, event.clientX - cx) - Math.atan2(y - cy, x - cx);
    const startAngle = item.rotation ?? 0;
    const step = event.shiftKey ? 15 : 1;
    const target = Math.round((startAngle + (radians * 180) / Math.PI) / step) * step;
    return limits ? limits.rotate(target) : rotateTo(item, editor.canvasSize, target);
  }

  const run = (mx: number, my: number): ShapePatch => {
    if (Array.isArray(grip)) {
      if (item.rotation)
        return resizeOriented(
          item,
          editor.canvasSize,
          grip,
          [mx, my],
          event.altKey,
          event.shiftKey,
          contain,
        );
      return resizeShape(
        points,
        item.curves,
        grip,
        mx,
        my,
        event.altKey,
        event.shiftKey,
        closedPath(item),
        contain,
      );
    }

    return moveAt ? moveAt(mx, my) : { points, curves: item.curves };
  };

  if (!limits || !fitsInitial) return run(dx, dy);

  const coupled = Array.isArray(grip) && Boolean(event.shiftKey || item.rotation);
  return clampDelta(dx, dy, coupled, run, limits.fits);
}

function useTransform(props: Props) {
  const { editor, item, points, preview, select } = props;

  function applyDrag(d: Drag, e: PointerEvent, finish: boolean) {
    const next = transform(props, d, e);
    editor.setPreviewRotation(finish ? undefined : next.rotation);
    if (!finish) return preview({ ...next, closed: closedPath(item) });
    preview();
    editor.patch(next, true);
  }

  const drag = useCapturedDrag<Drag>({
    onMove(d, e, schedule) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 2) d.moved = true;
      if (!d.moved) return;
      schedule.geometry(() => applyDrag(d, e, false));
    },
    onEnd(d, e) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 2) d.moved = true;
      if (!d.moved) {
        if (d.grip === "move" && d.rect.width > 0 && d.rect.height > 0)
          select(clientToCanvas(d.x, d.y, d.rect), e, d.onPath);
        return;
      }

      applyDrag(d, e, true);
    },
    onCancel() {
      editor.setPreviewRotation(undefined);
      preview();
    },
  });

  function start(event: PointerEvent, grip: Grip, onPath = false) {
    drag.begin(event, (rect) => {
      const { contain, limits, fitsInitial } = dragLimits(editor);
      const moveAt =
        grip === "move" || typeof grip === "number"
          ? createMoveTransform(item, points, contain, grip)
          : undefined;
      return {
        pointerId: event.pointerId,
        grip,
        onPath,
        rect,
        x: event.clientX,
        y: event.clientY,
        moved: false,
        contain,
        limits,
        fitsInitial,
        moveAt,
      };
    });
  }

  return { root: drag.root, events: drag.events, start };
}

function HandleGrip({
  point,
  kind,
  label,
  cursor,
  pad,
  line,
  frame,
  onStart,
}: {
  point: Point2D;
  kind: Grip;
  label: string;
  cursor: string;
  pad: number;
  line: boolean;
  frame: ReturnType<typeof orientedFrame>;
  onStart: (e: PointerEvent, kind: Grip) => void;
}) {
  const [a, b] = Array.isArray(kind) ? kind : [0.5, 0.5];
  const lx = (a - 0.5) * 2;
  const ly = (b - 0.5) * 2;
  const ox = (lx * frame.c - ly * frame.s) * pad;
  const oy = (lx * frame.s + ly * frame.c) * pad;
  const pos = pad
    ? {
        left: `calc(${(100 * point[0]) / W}% + ${ox.toFixed(1)}px)`,
        top: `calc(${(100 * point[1]) / H}% + ${oy.toFixed(1)}px)`,
      }
    : position(point);

  return (
    <button
      type="button"
      aria-label={label}
      className={s.handle}
      style={{
        ...pos,
        cursor,
        transform: `translate(-50%,-50%) rotate(${line ? 0 : frame.degrees}deg)`,
      }}
      onPointerDown={(e) => onStart(e, kind)}
    />
  );
}

export function TransformBox(props: Props) {
  const { item, draft, outset = false } = props;
  const points = draft?.points ?? props.points;
  const active = { ...item, ...draft };
  const isClosed = closedPath(active);
  const curve = pathVertices(pathOf(active), isClosed);
  const frame = orientedFrame(active, props.editor.canvasSize);
  const top = frame.at([0.5, 0]);
  const pad = outset ? 16 : 0;
  const baseOffset = top[0] < 65 || top[0] > W - 65 || top[1] < 60 || top[1] > H - 60 ? -30 : 30;
  const offset = baseOffset > 0 ? baseOffset + pad : baseOffset;
  const cursorStep = Math.round(frame.degrees / 45);
  const line = points.length === 2 && !item.curves;
  const { root, events, start } = useTransform(props);

  return (
    <div className={s.overlay} data-transform="" ref={root} {...events}>
      <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {!line && (
          <polygon
            className={s.moveArea}
            onPointerDown={(e) => {
              if (outset && e.shiftKey && !isClosed) return;
              start(e, "move");
            }}
            points={[0, 2, 4, 6].map((i) => frame.at(HANDLES[i] ?? [0, 0])).join(" ")}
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
              onPointerDown={(e) => start(e, "move", true)}
            >
              <title>Drag to move · Double-click to edit contour</title>
            </polyline>
          </>
        )}
      </svg>
      {line
        ? points.map((p, i) => (
            <HandleGrip
              key={i === 0 ? "start" : "end"}
              point={p}
              kind={i}
              label={i ? "Line end" : "Line start"}
              cursor="grab"
              pad={pad}
              line={line}
              frame={frame}
              onStart={start}
            />
          ))
        : HANDLES.map(([a, b], i) => {
            const label = `Resize ${RESIZE_LABELS[i]}`;
            const cursor = RESIZE_CURSORS[(((i + cursorStep) % 4) + 4) % 4] ?? "grab";
            return (
              <HandleGrip
                key={label}
                point={frame.at([a, b])}
                kind={[a, b]}
                label={label}
                cursor={cursor}
                pad={pad}
                line={line}
                frame={frame}
                onStart={start}
              />
            );
          })}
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
