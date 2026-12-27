import { type PointerEvent, type RefObject, useEffect, useEffectEvent, useState } from "react";
import { pathVertices } from "../../../shared/geometry/path-edit.js";
import { H, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { sideOf } from "../../../shared/zones/dividers.js";
import { multiSelect } from "../../frame-selection.js";
import { hoveredIndex, type PartHover } from "../use-editing.js";
import { canvasDistancePx, clientToCanvas, position } from "./coords.js";
import s from "./geometry.module.css";
import { useCapturedDrag } from "./raf-drag.js";
import type { ZoneEditor } from "./zone-editor.js";

function pointerDistance(e: PointerEvent, rect: DOMRect, m: ZoneEditor) {
  if (rect.width <= 0 || rect.height <= 0 || !m.metric.total) return 0;
  return m.metric.nearest(clientToCanvas(e.clientX, e.clientY, rect)) / m.metric.total;
}

interface Drag {
  pointerId: number;
  index: number;
  rect: DOMRect;
  at: number;
  last: number;
  offset: number;
  changed: boolean;
  model: ZoneEditor;
}

function advanceDrag(d: Drag, e: PointerEvent): boolean {
  const { rect, model } = d;
  if (rect.width <= 0 || rect.height <= 0) return false;

  const n = pointerDistance(e, rect, model);
  let delta = n - d.last;
  if (model.closed && Math.abs(delta) > 0.5) delta -= Math.sign(delta);
  if (!d.changed && Math.abs(delta) < 1e-6) return false;

  d.changed = true;
  d.last = n;
  d.offset += delta;
  return true;
}

function dragStep(d: Drag, e: PointerEvent) {
  const pixel = d.model.width / d.rect.width / d.model.metric.total;
  return {
    target: d.at + d.offset,
    snap: e.altKey ? 0 : 6 * pixel,
    min: 12 * pixel,
  };
}

function useDivider(m: ZoneEditor) {
  const [moving, setMoving] = useState<number>();
  const drag = useCapturedDrag<Drag>({
    onMove(d, e, schedule) {
      if (!advanceDrag(d, e)) return;
      const { target, snap, min } = dragStep(d, e);
      schedule.document(() => d.model.move(d.index, target, false, snap, min));
    },
    onEnd(d, e) {
      setMoving(undefined);
      if (!advanceDrag(d, e)) return;
      const { target, snap, min } = dragStep(d, e);
      d.model.move(d.index, target, true, snap, min);
    },
    onCancel() {
      setMoving(undefined);
    },
  });

  function start(e: PointerEvent, index: number) {
    e.stopPropagation();
    const at = m.cuts[index];
    if (at === undefined || !m.metric.total) return;

    drag.begin(e, (rect) => {
      if (rect.width <= 0 || rect.height <= 0) return null;

      setMoving(index);
      return {
        pointerId: e.pointerId,
        index,
        rect,
        at,
        last: pointerDistance(e, rect, m),
        offset: 0,
        changed: false,
        model: m,
      };
    });
  }

  return { root: drag.root, events: drag.events, start, moving };
}

function CornerStops({ model: m }: { model: ZoneEditor }) {
  if (!m.editing || m.metric.total <= 0) return null;

  const seen = new Map<number, number>();
  const pinned = new Set(m.pins);

  return m.stops.map((stop, idx) => {
    if (stop < 0 || pinned.has(idx)) return null;
    const dup = seen.get(stop) ?? 0;
    seen.set(stop, dup + 1);
    return (
      <span
        key={`${stop}:${dup}`}
        className={s.stopDot}
        style={position(m.metric.at(stop * m.metric.total))}
        aria-hidden="true"
      />
    );
  });
}

function DividerHandle({
  model: m,
  index,
  selected,
  moving,
  highlighted,
  onStart,
}: {
  model: ZoneEditor;
  index: number;
  selected: boolean;
  moving: boolean;
  highlighted: boolean;
  onStart: (e: PointerEvent, index: number) => void;
}) {
  if (!m.units) return null;
  const n = m.cuts[index];
  if (n === undefined) return null;
  const label = `Divider ${index + 1}`;
  return (
    <button
      type="button"
      className={s.handle}
      aria-label={label}
      aria-pressed={selected}
      title={label}
      data-moving={moving || selected}
      data-highlight={highlighted}
      style={position(m.metric.at(n * m.metric.total))}
      onPointerDown={(e) => onStart(e, index)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          m.move(index, n + (e.key === "ArrowLeft" ? -1 : 1) / m.units);
        }
      }}
    />
  );
}

interface Props {
  model: ZoneEditor;
  studio: PartHover;
  contourClick: (event: PointerEvent) => boolean;
  cursorRef: RefObject<Point2D | null>;
}

export function ZoneOverlay({ model: m, studio, contourClick, cursorRef }: Props) {
  const { root, events, start, moving } = useDivider(m);
  const contour = pathVertices(m.path, m.closed).join(" ");
  const hoverUnderCursor = useEffectEvent(() => {
    const pos = cursorRef.current;
    const rect = root.current?.getBoundingClientRect();
    if (!pos || !rect?.width || !m.metric.total || !m.rows.length) return;
    const dist = m.metric.nearest(pos);
    if (canvasDistancePx(m.metric.at(dist), pos, rect) > 8) return;
    const seg = sideOf(m.rows, Math.min(1 - 1e-8, dist / m.metric.total));
    if (seg >= 0) studio.setHoveredPart(seg);
  });

  useEffect(() => {
    hoverUnderCursor();
  }, []);

  function hit(points: string, index?: number) {
    return (
      <polyline
        points={points}
        className={s.hit}
        {...studio.partEvents(index ?? "entire")}
        onPointerDown={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.stopPropagation();
          if (e.button === 0 && !contourClick(e)) m.pick(index, multiSelect(e));
        }}
      />
    );
  }

  function mark(i: number) {
    const selected = m.isSelected(i);
    const hover = moving === undefined && studio.hoveredPart === i;

    return m.visible(i).map((part) => {
      const points = part.join(" ");
      return (
        <g key={points}>
          {(selected || hover) && (
            <polyline points={points} className={selected ? s.active : s.preview} />
          )}
          {hit(points, i)}
        </g>
      );
    });
  }

  const activeZone = m.selected.length === 1 ? m.selected[0] : undefined;
  const focusBounds = activeZone !== undefined ? m.boundaries(activeZone) : undefined;
  const hoveredCut = hoveredIndex(studio.hoveredPart, "cut:");
  const hoveredStopIdx = hoveredIndex(studio.hoveredPart, "stop:");
  const hoveredStop = hoveredStopIdx !== undefined ? m.stops[hoveredStopIdx] : undefined;

  return (
    <div ref={root} className={s.overlay} data-zones="" {...events}>
      <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {contour && (
          <polyline
            className={studio.hoveredPart === "entire" ? s.preview : s.track}
            points={contour}
          />
        )}
        {contour && !m.rows.length && hit(contour)}
        {m.rows.map((_, i) => mark(i))}
      </svg>
      <CornerStops model={m} />
      {m.editing &&
        m.cuts.map((_, i) => (
          <DividerHandle
            // biome-ignore lint/suspicious/noArrayIndexKey: cut values change while dragging; ordinal key preserves pointer capture
            key={i}
            model={m}
            index={i}
            selected={focusBounds?.start === i || focusBounds?.end === i}
            moving={moving === i}
            highlighted={hoveredCut === i}
            onStart={(e, index) => {
              studio.setHoveredPart(null);
              start(e, index);
            }}
          />
        ))}
      {hoveredStop !== undefined && hoveredStop >= 0 && m.metric.total > 0 && (
        <span
          className={s.handle}
          style={position(m.metric.at(hoveredStop * m.metric.total))}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
