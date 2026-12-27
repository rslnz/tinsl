import { type PointerEvent, useMemo, useRef, useState } from "react";
import { type Candidate, candidatesAt } from "../../../shared/geometry/picking.js";
import type { Point2D } from "../../../shared/index.js";
import { H, type Placement, sourceKey, W } from "../../../shared/scene/scene.js";
import {
  isPointEditing,
  multiSelect,
  selectContour,
  selectZones,
  toggleZone,
} from "../../frame-selection.js";
import { IconCheck, IconChevronLeft, IconChevronRight } from "../../ui/icons.js";
import { useOutsideDismiss } from "../../ui/use-outside-dismiss.js";
import { useScenes } from "../scene-context.js";
import type { Studio } from "../use-studio.js";
import styles from "./selection.module.css";
import { zoneAt } from "./zone-editor.js";

interface Spot {
  point: Point2D;
  client: Point2D;
  index: number;
  chosen?: string;
  cycled?: boolean;
}

function nearby(spot: Spot | null, e: PointerEvent) {
  return !!spot && Math.hypot(spot.client[0] - e.clientX, spot.client[1] - e.clientY) <= 6;
}

export function useContourToggle(onToggle: (id: string) => void) {
  const lastClick = useRef<
    { id: string; time: number; eventTime: number; client: Point2D } | undefined
  >(undefined);

  return (e: PointerEvent, id: string | undefined) => {
    const previous = lastClick.current;
    if (previous?.eventTime === e.timeStamp) return false;

    const time = performance.now();
    lastClick.current = undefined;
    if (!id || multiSelect(e) || e.metaKey || e.ctrlKey || e.button !== 0) return false;

    const hit =
      previous?.id === id &&
      time - previous.time < 450 &&
      Math.hypot(e.clientX - previous.client[0], e.clientY - previous.client[1]) < 10;

    if (!hit) {
      lastClick.current = {
        id,
        time,
        eventTime: e.timeStamp,
        client: [e.clientX, e.clientY],
      };
      return false;
    }

    onToggle(id);
    return true;
  };
}

function nextDeepCandidate(
  list: Candidate[],
  current: string | undefined,
  spot: Spot | null,
  active: Candidate | undefined,
): Candidate | undefined {
  if (spot?.cycled) {
    const target = list.find((row) => row.key === active?.key);
    if (target) return target;
  }

  const idx = list.findIndex((row) => row.key === current);
  return idx < 0 ? list[0] : list[(idx + 1) % list.length];
}

function keysOf(rows: readonly Candidate[]) {
  return rows.map((r) => r.key).join();
}

function deepSpot(
  list: Candidate[],
  row: Candidate,
  spot: Spot | null,
  point: Point2D,
  e: PointerEvent,
): Spot {
  return {
    point: spot?.point ?? point,
    client: spot?.client ?? [e.clientX, e.clientY],
    index: Math.max(
      0,
      list.findIndex((entry) => entry.key === row.key),
    ),
    chosen: row.key,
    cycled: false,
  };
}

function selectSegmentOnPath(
  studio: Studio,
  current: string | undefined,
  point: Point2D,
  e: PointerEvent,
): boolean {
  const selected = studio.item;
  if (!selected || selected.id !== current) return false;

  const style = studio.styles[selected.style];
  const segment = style ? zoneAt(selected, style, studio.canvasSize, point) : undefined;
  if (segment === undefined) return false;

  studio.select(
    multiSelect(e)
      ? toggleZone(studio.selection, selected.id, segment)
      : selectZones(selected.id, [segment]),
  );

  return true;
}

export function useSelection(studio: Studio, items: Placement[]) {
  const { scenes } = useScenes();
  const [spot, set] = useState<Spot | null>(null);
  const [pinned, pin] = useState<Point2D | null>(null);
  const [menu, open] = useState(false);

  function dismiss() {
    open(false);
    pin(null);
    set(null);
  }

  const toggleContour = useContourToggle((id) => {
    dismiss();
    studio.select(isPointEditing(studio.selection) ? null : selectContour(id, [0]));
  });
  const contourClick = (e: PointerEvent, item = studio.item) =>
    toggleContour(e, item?.points ? item.id : undefined);

  const sources = useMemo(() => scenes[studio.scene]?.sources ?? [], [scenes, studio.scene]);
  const current = studio.item?.id ?? (studio.anchor && sourceKey(studio.anchor));
  const at = (point: Point2D | null) => candidatesAt(sources, items, studio.styles, point);

  const matchPoint = spot?.chosen && current !== spot.chosen ? null : (spot?.point ?? null);
  const matches = useMemo(
    () => candidatesAt(sources, items, studio.styles, matchPoint),
    [sources, items, studio.styles, matchPoint],
  );

  const stack = useMemo(
    () => candidatesAt(sources, items, studio.styles, pinned),
    [sources, items, studio.styles, pinned],
  );

  const selectedIndex = stack.findIndex((r) => r.key === current);
  const index = (spot?.index ?? 0) % Math.max(matches.length, 1);
  const active = matches.find((row) => row.key === spot?.chosen) ?? matches[index];

  function choose(row: Candidate, point: Point2D) {
    pin(point);
    if (row.item) studio.focus(row.item.id);
    else studio.focus("", row.src);
  }

  function preview(point: Point2D, e: PointerEvent) {
    if (menu || (spot?.chosen === current && spot?.chosen && nearby(spot, e))) return;

    const nextKeys = keysOf(at(point));
    const same = keysOf(matches) === nextKeys;
    if (same && (!nextKeys || !spot?.chosen)) return;

    set({
      point,
      client: [e.clientX, e.clientY],
      index: same ? index : 0,
      cycled: same && spot?.cycled,
    });
  }

  function deepPick(list: Candidate[], point: Point2D, e: PointerEvent) {
    const row = nextDeepCandidate(list, current, spot, active);
    if (!row) return;
    choose(row, point);
    set(deepSpot(list, row, spot, point, e));
  }

  function select(point: Point2D, e: PointerEvent, onPath = false) {
    const list = at(point);
    if (!list.length) {
      dismiss();
      return studio.select(null);
    }

    if (e.metaKey || e.ctrlKey) return deepPick(list, point, e);

    const hitsCurrent = list.some((row) => row.key === current);
    if (studio.item && hitsCurrent && contourClick(e, studio.item)) return;
    if (onPath && selectSegmentOnPath(studio, current, point, e)) return;

    pin(list.length > 1 && hitsCurrent ? point : null);
  }

  function context(point: Point2D, client: Point2D) {
    const rows = at(point);
    if (!rows.length) return dismiss();

    const rowIndex = Math.max(
      0,
      rows.findIndex((row) => row.key === current),
    );

    set({ point, client, index: rowIndex });
    open(true);
  }

  function cycle(i: number, apply = false) {
    const row = matches[i];
    if (!row || !spot) return;

    set({ ...spot, index: i, cycled: !apply, chosen: apply ? row.key : undefined });
    if (apply) {
      open(false);
      choose(row, spot.point);
    }
  }

  function step(delta: number) {
    const next = (selectedIndex + delta + stack.length) % stack.length;
    const row = stack[next];
    if (!pinned || !row) return;

    set(null);
    choose(row, pinned);
  }

  function leave() {
    if (!menu && !spot?.chosen) set(null);
  }

  return {
    contourClick,
    hitsSelected: (point: Point2D) => at(point).some((row) => row.key === current),
    spot,
    index,
    matches,
    active,
    menu,
    preview,
    context,
    select,
    cycle,
    leave,
    dismiss,
    stack,
    selectedIndex,
    step,
  };
}

type Picker = ReturnType<typeof useSelection>;

export function PickerOverlay({ picker }: { picker: Picker }) {
  const { spot, active, menu, index, matches, cycle, dismiss } = picker;
  const ref = useRef<HTMLDivElement>(null);

  useOutsideDismiss(menu, [ref], dismiss, { captureEscape: true });

  if (!spot || !active || !menu) return null;

  const x = (spot.point[0] / W) * 100;
  const y = (spot.point[1] / H) * 100;
  const left = x > 60 ? { right: `calc(${100 - x}% + 12px)` } : { left: `calc(${x}% + 12px)` };

  return (
    <div
      className={styles.menu}
      data-popover-menu=""
      ref={ref}
      style={{ ...left, top: `clamp(0px,${y}%,100% - min(230px,100%))` }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {matches.map((row, i) => (
        <button
          key={row.key}
          type="button"
          aria-pressed={i === index}
          onPointerEnter={() => cycle(i)}
          onFocus={() => cycle(i)}
          onClick={() => cycle(i, true)}
        >
          {row.name}
          {index === i && <IconCheck size={14} />}
        </button>
      ))}
    </div>
  );
}

export function StackNav({ picker }: { picker: Picker }) {
  const { stack: matches, selectedIndex: index, step } = picker;
  const active = matches[index];
  if (matches.length < 2 || !active || picker.menu) return null;

  return (
    <div className={styles.nav}>
      <button type="button" title="Previous ([)" onClick={() => step(-1)}>
        <IconChevronLeft size={14} />
      </button>
      <span className={styles.navName} title={active.name}>
        {active.name}
      </span>
      <small className={styles.navCount}>
        {index + 1} / {matches.length}
      </small>
      <button type="button" title="Next (])" onClick={() => step(1)}>
        <IconChevronRight size={14} />
      </button>
    </div>
  );
}
