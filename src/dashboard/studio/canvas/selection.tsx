import { type PointerEvent, useEffect, useRef, useState } from "react";
import { type Candidate, candidatesAt, nextPick } from "../../../shared/geometry/picking.js";
import type { Point2D } from "../../../shared/index.js";
import {
  H,
  type Placement,
  type Project,
  type Source,
  sourceKey,
  W,
} from "../../../shared/scene/scene.js";
import {
  isPointEditing,
  multiSelect,
  selectContour,
  selectZones,
  toggleZone,
} from "../../frame-selection.js";
import { IconCheck, IconChevronLeft, IconChevronRight } from "../../ui/icons.js";
import { useScenes } from "../scene-context.js";
import styles from "./selection.module.css";
import { zoneAt } from "./zone-editor.js";

interface SelectionProps {
  studio: import("../use-studio.js").Studio;
  scene: number;
  items: Placement[];
  styles: Project["styles"];
  selected?: Placement;
  anchor?: Source;
  onPick: (src: Source) => void;
  onSelect: (id: string) => void;
}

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

// The first click can open Zones and unmount the transformation handles.
function useContourClick(props: SelectionProps, dismiss: () => void) {
  const lastClick = useRef<
    { id: string; time: number; eventTime: number; client: Point2D } | undefined
  >(undefined);
  return (e: PointerEvent, item = props.selected) => {
    const previous = lastClick.current;
    if (previous?.eventTime === e.timeStamp) return false;
    const time = performance.now();
    lastClick.current = undefined;
    if (!item?.points || multiSelect(e) || e.button !== 0) return false;

    if (
      previous?.id === item.id &&
      time - previous.time < 300 &&
      Math.hypot(e.clientX - previous.client[0], e.clientY - previous.client[1]) < 6
    ) {
      dismiss();
      props.studio.select(
        isPointEditing(props.studio.selection) ? null : selectContour(item.id, [0]),
      );
      return true;
    }

    lastClick.current = {
      id: item.id,
      time,
      eventTime: e.timeStamp,
      client: [e.clientX, e.clientY],
    };
    return false;
  };
}

export function useSelection(props: SelectionProps) {
  const { scenes } = useScenes();

  const { selection, select: selectSection } = props.studio;
  const contourClick = useContourClick(props, dismiss);

  const [spot, set] = useState<Spot | null>(null);
  const [pinned, pin] = useState<Point2D | null>(null);
  const [menu, open] = useState(false);

  const sources = scenes[props.scene]?.sources ?? [];

  const current = props.selected?.id ?? (props.anchor && sourceKey(props.anchor));

  const at = (point: Point2D | null) => candidatesAt(sources, props.items, props.styles, point);

  const matches = at(spot?.chosen && current !== spot.chosen ? null : (spot?.point ?? null));

  const stack = at(pinned);
  const selectedIndex = stack.findIndex((r) => r.key === current);
  const index = (spot?.index ?? 0) % Math.max(matches.length, 1);
  const active = matches.find((row) => row.key === spot?.chosen) ?? matches[index];

  function choose(row: Candidate, point: Point2D) {
    pin(point);

    if (row.item) props.onSelect(row.item.id);
    else props.onPick(row.src);
  }

  function preview(point: Point2D, e: PointerEvent) {
    if (menu || (spot?.chosen === current && spot?.chosen && nearby(spot, e))) return;

    const same =
      matches.map((r) => r.key).join() ===
      at(point)
        .map((r) => r.key)
        .join();

    set({
      point,
      client: [e.clientX, e.clientY],
      index: same ? index : 0,
      cycled: same && spot?.cycled,
    });
  }

  function selectedZone(item: Placement | undefined, pos: Point2D) {
    if (!item || item.id !== current) return;
    const style = props.styles[item.style];
    if (style) return zoneAt(item, style, props.studio.canvasSize, pos);
  }

  function startIndex(list: Candidate[], shift: boolean) {
    const selected = list.findIndex((row) => row.key === current);
    if (selected >= 0 && props.selected?.contour && (shift || !spot?.cycled)) return selected;
    return Math.max(
      0,
      list.findIndex((row) => row.key === active?.key),
    );
  }

  function select(point: Point2D, e: PointerEvent, onPath = false) {
    if (onPath && !spot?.cycled && props.selected) {
      const id = selectedZone(props.selected, point);
      if (id !== undefined) return selectSection(selectZones(props.selected.id, [id]));
    }

    const sameSpot = spot?.chosen === current && !!spot?.chosen && nearby(spot, e);
    const pos = sameSpot && spot ? spot.point : point;
    const list = at(pos);
    if (!list.length) {
      dismiss();
      selectSection(null);
      return;
    }

    const repeat = sameSpot || list.some((row) => row.key === current);
    pick(list, pos, e, repeat, onPath);
  }

  function pick(list: Candidate[], pos: Point2D, e: PointerEvent, repeat: boolean, onPath = false) {
    const start = startIndex(list, e.shiftKey);
    const item = list[start]?.item;

    const section = selection?.edit === "zones" ? selection.zones[0] : undefined;
    const segment = onPath ? selectedZone(item, pos) : undefined;
    if (multiSelect(e) && item && segment !== undefined) {
      selectSection(toggleZone(selection, item.id, segment));
      return;
    }

    const { index, side } = nextPick(start, list.length, !!repeat, segment, section);
    const row = list[index];
    if (!row) return;
    if (row.item && row.item.id === current && contourClick(e, row.item)) return;

    set({ point: pos, client: [e.clientX, e.clientY], index, chosen: row.key });
    choose(row, pos);

    if (side !== undefined) selectSection(selectZones(row.key, [side]));
  }

  function context(point: Point2D, client: Point2D) {
    const rows = at(point);

    if (!rows.length) {
      dismiss();
      return;
    }

    const index = Math.max(
      0,
      rows.findIndex((row) => row.key === current),
    );

    set({ point, client, index });
    open(true);
  }

  function cycle(i: number, apply = false) {
    const row = matches[i];
    if (!row || !spot) return;

    set({ ...spot, index: i, cycled: true, chosen: apply ? row.key : undefined });

    if (apply) choose(row, spot.point);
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

  function dismiss() {
    open(false);
    pin(null);
    set(null);
  }

  return {
    contourClick,
    hitsSelected: (point: Point2D) => at(point).some((row) => row.key === current),
    spot,
    index,
    matches,
    active,
    menu,
    open,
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
  const { spot, active, menu, index, matches, cycle, open, dismiss } = picker;

  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;

    const outside = (e: globalThis.PointerEvent) => {
      if (e.target instanceof Node && !ref.current?.contains(e.target)) dismiss();
    };

    document.addEventListener("pointerdown", outside);

    return () => document.removeEventListener("pointerdown", outside);
  }, [menu, dismiss]);

  if (!spot || !active || !menu) return null;

  const x = (spot.point[0] / W) * 100,
    y = (spot.point[1] / H) * 100;
  const left = x > 60 ? { right: `calc(${100 - x}% + 12px)` } : { left: `calc(${x}% + 12px)` };

  return (
    <div
      className={styles.menu}
      data-popover-menu=""
      ref={ref}
      style={{ ...left, top: `clamp(0px,${y}%,100% - min(230px,100%))` }}
    >
      {matches.map((row, i) => (
        <button
          key={row.key}
          type="button"
          aria-pressed={i === index}
          onPointerEnter={() => cycle(i)}
          onFocus={() => cycle(i)}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            open(false);
            cycle(i, true);
          }}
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
      <button type="button" title="Previous layer" onClick={() => step(-1)}>
        <IconChevronLeft size={14} />
      </button>
      <span className={styles.navName} title={active.name}>
        {active.name}
      </span>
      <small className={styles.navCount}>
        {index + 1} / {matches.length}
      </small>
      <button type="button" title="Next layer" onClick={() => step(1)}>
        <IconChevronRight size={14} />
      </button>
    </div>
  );
}
