import { type PointerEvent, useEffect, useRef, useState } from "react";
import { pathVertices } from "../../../shared/geometry/path-edit.js";
import { H, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { multiSelect } from "../../frame-selection.js";
import { hoveredIndex } from "../use-editing.js";
import type { Studio } from "../use-studio.js";
import s from "./geometry.module.css";
import { position } from "./transform-box.js";
import { type ZoneEditor, zoneAt } from "./zone-editor.js";

function pointerDistance(e: PointerEvent, rect: DOMRect, m: ZoneEditor) {
  return (
    m.metric.nearest([
      ((e.clientX - rect.left) * W) / rect.width,
      ((e.clientY - rect.top) * H) / rect.height,
    ]) / m.metric.total
  );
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

function useDivider(m: ZoneEditor) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [moving, setMoving] = useState<number>();
  function start(e: PointerEvent, index: number) {
    e.stopPropagation();
    const at = m.cuts[index];
    if (
      !root.current ||
      at === undefined ||
      !m.metric.total ||
      drag.current ||
      !e.isPrimary ||
      e.button !== 0
    )
      return;
    const rect = root.current.getBoundingClientRect();
    const last = pointerDistance(e, rect, m);
    drag.current = {
      pointerId: e.pointerId,
      index,
      rect,
      at,
      last,
      offset: 0,
      changed: false,
      model: m,
    };
    setMoving(index);
    root.current.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent, finish = false) {
    if (drag.current?.pointerId !== e.pointerId) return;
    const d = drag.current;
    e.stopPropagation();
    if (finish) {
      drag.current = null;
      setMoving(undefined);
    }

    const { rect, model } = d;
    const n = pointerDistance(e, rect, model);
    let delta = n - d.last;
    if (model.closed && Math.abs(delta) > 0.5) delta -= Math.sign(delta);
    if (!d.changed && Math.abs(delta) < 1e-6) return;
    d.changed = true;
    d.last = n;
    d.offset += delta;
    const pixel = model.width / rect.width / model.metric.total;
    model.move(d.index, d.at + d.offset, finish, e.altKey ? 0 : 6 * pixel, 12 * pixel);
  }

  function cancel(event: PointerEvent) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setMoving(undefined);
  }

  return { root, start, move, cancel, moving };
}

interface Props {
  model: ZoneEditor;
  studio: Studio;
  contourClick: (event: PointerEvent) => boolean;
  cursor: Point2D | null;
}

export function ZoneOverlay({ model: m, studio, contourClick, cursor }: Props) {
  const { root, start, move, cancel, moving } = useDivider(m);
  const contour = pathVertices(m.path, m.closed).join(" ");
  const mountRef = useRef({ cursor, m, studio });
  mountRef.current = { cursor, m, studio };

  useEffect(() => {
    const { cursor: pos, m: model, studio: current } = mountRef.current;
    const rect = root.current?.getBoundingClientRect();
    if (!pos || !rect?.width || !model.metric.total || !current.item || !current.style?.dividers)
      return;
    const nearest = model.metric.at(model.metric.nearest(pos));
    const dist = Math.hypot(
      ((nearest[0] - pos[0]) * rect.width) / W,
      ((nearest[1] - pos[1]) * rect.height) / H,
    );
    if (dist > 8) return;
    const seg = zoneAt(current.item, current.style, current.canvasSize, pos);
    if (seg !== undefined) current.setHoveredPart(seg);
  }, [root]);

  function hit(points: string, index?: number) {
    return (
      <polyline
        points={points}
        className={s.hit}
        {...studio.partEvents(index ?? "entire")}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (e.button === 0 && !contourClick(e)) m.pick(index, multiSelect(e));
        }}
      />
    );
  }

  function mark(i: number) {
    const selected = m.selected.includes(i);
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

  function marker(index: number, label: string) {
    if (!m.units) return null;
    const n = m.cuts[index];
    if (n === undefined) return null;
    const isStart = focusBounds?.start === index;
    const isEnd = focusBounds?.end === index;
    const isSelected = isStart || isEnd;
    return (
      <button
        type="button"
        key={index}
        className={s.handle}
        aria-label={label}
        aria-pressed={isSelected}
        title={label}
        data-boundary={isStart ? "start" : "end"}
        data-moving={moving === index || isSelected}
        data-highlight={hoveredCut === index}
        style={position(m.metric.at(n * m.metric.total))}
        onPointerDown={(e) => {
          studio.setHoveredPart(null);
          start(e, index);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            m.move(index, n + (e.key === "ArrowLeft" ? -1 : 1) / m.units);
          }
        }}
      />
    );
  }

  const hoveredStopIdx = hoveredIndex(studio.hoveredPart, "stop:");
  const hoveredStop = hoveredStopIdx !== undefined ? m.stops[hoveredStopIdx] : undefined;

  return (
    <div
      ref={root}
      className={s.overlay}
      data-zones=""
      onPointerMove={(e) => move(e)}
      onPointerUp={(e) => move(e, true)}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
    >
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
      {m.editing &&
        m.metric.total > 0 &&
        m.stops.map((stop, idx) =>
          stop >= 0 && !m.pins.includes(idx) ? (
            <span
              key={stop}
              className={s.stopDot}
              style={position(m.metric.at(stop * m.metric.total))}
              aria-hidden="true"
            />
          ) : null,
        )}
      {m.editing && m.cuts.map((_, i) => marker(i, `Divider ${i + 1}`))}
      {hoveredStop !== undefined && hoveredStop >= 0 && m.metric.total > 0 && (
        <span
          className={s.handle}
          data-boundary="start"
          style={position(m.metric.at(hoveredStop * m.metric.total))}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
