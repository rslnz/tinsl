import { useRef } from "react";
import { smoothHandles } from "../../../shared/geometry/bezier.js";
import { canRound, setCorners } from "../../../shared/geometry/corners.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { bounds, H, requiresClosedShape, W } from "../../../shared/scene/scene.js";
import { selectContour } from "../../frame-selection.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import type { Studio } from "../use-studio.js";
import s from "./panels.module.css";
import { TransformInput } from "./transform-input.js";

export function useCorners(studio: Studio) {
  const { item } = studio;
  const points = item?.points;
  const chosen = studio.selection?.edit === "contour" ? studio.selection.vertices : [];
  const last = useRef<{ key: string; index: number; at: number } | undefined>(undefined);
  const key = [item?.id, points?.length, item?.closed, item?.hidden].join(":");

  function set(vertices: number[]) {
    if (!item) return;
    studio.select(selectContour(item.id, vertices));
  }

  function eligible(i: number) {
    return !item?.curves?.[i] && canRound(i, points?.length ?? 0, !!item?.closed);
  }

  const indices = chosen.filter(eligible);
  const value = (i: number) => item?.corners?.[i] ?? item?.rounding ?? 0;

  function round(amount?: number, record = true, targets = indices) {
    if (!item || !targets.length) return;
    studio.patch(
      item,
      {
        target: item.target,
        points: item.points,
        corners: setCorners(item.corners, targets, amount),
      },
      record,
    );
  }

  const minimum = item && requiresClosedShape(item, studio.project) ? 3 : 2;
  const canRemove = (points?.length ?? 0) - Math.max(1, chosen.length) >= minimum;

  function remove(index: number) {
    if (canRemove && points)
      studio.editPath(
        points.filter((_, i) => (chosen.length > 1 ? !chosen.includes(i) : i !== index)),
      );
  }

  function toggle(index: number) {
    set(chosen.includes(index) ? chosen.filter((i) => i !== index) : [...chosen, index]);
  }

  function toggleSmooth(index: number) {
    if (!item || !points || !canRound(index, points.length, !!item.closed)) return;
    const curves = { ...item.curves };
    const next = item.curves?.[index]
      ? undefined
      : smoothHandles(points, index, !!item.closed, 100);
    if (next) curves[index] = next;
    else delete curves[index];
    studio.patch(
      item,
      {
        target: item.target,
        points,
        ...(next && item.rounding ? { rounding: 0 } : undefined),
        curves: Object.keys(curves).length ? curves : undefined,
      },
      true,
    );
  }

  function choose(index: number, multiple = false) {
    const at = performance.now();
    const twice =
      last.current?.key === key && last.current.index === index && at - last.current.at < 350;
    last.current = multiple || twice ? undefined : { key, index, at };
    if (twice && !multiple) toggleSmooth(index);

    if (!multiple) set([index]);
    else toggle(index);
  }

  function focus(index: number) {
    last.current = undefined;
    set([index]);
  }

  function clear() {
    last.current = undefined;
    if (chosen.length) set([]);
  }

  return { chosen, indices, value, round, choose, focus, clear, remove, canRemove };
}

export type CornersControl = ReturnType<typeof useCorners>;

interface Props {
  studio: Studio;
  control: CornersControl;
  size: Video;
}

function PointPosition({ studio, size, control }: Props) {
  const points = studio.item?.points;
  if (!points) return null;

  const selected = new Set(control.chosen);
  const box = bounds(points.filter((_, i) => selected.has(i)));

  const field = (axis: 0 | 1) => {
    const label = axis === 0 ? "X" : "Y";
    const extent = axis === 0 ? size.width : size.height;
    const ratio = extent / (axis === 0 ? W : H);
    const value = Math.round(box[axis] * ratio);

    const update = (next: number, record: boolean) => {
      const moved = points.map((point, i) => {
        if (!selected.has(i)) return point;
        const copy: typeof point = [...point];
        copy[axis] += next / ratio - box[axis];
        return copy;
      });

      studio.editPath(moved, undefined, record);
    };

    return (
      <TransformInput
        label={label}
        value={value}
        min={-Math.round(extent / 2)}
        max={Math.round(extent * 1.5)}
        update={update}
      />
    );
  };

  return (
    <div className={s.grid}>
      {field(0)}
      {field(1)}
    </div>
  );
}

function Smoothness({ control, studio }: Props) {
  const item = studio.item;
  const points = item?.points;
  if (!item || !points) return null;

  const closed = Boolean(item.closed);
  const valid = control.chosen.filter((i) => canRound(i, points.length, closed));
  const first = valid[0];
  if (first === undefined) return null;

  const tensionOf = (i: number) => {
    const h = item.curves?.[i];
    if (!h) return 0;
    return Math.round(h.tension ?? 100);
  };

  const current = tensionOf(first);
  const mixed = valid.some((i) => tensionOf(i) !== current);

  function setSmooth(amount: number, record: boolean) {
    if (!item || !points) return;
    const curves = { ...item.curves };
    for (const i of valid) {
      const next = smoothHandles(points, i, closed, amount);
      if (next) curves[i] = next;
      else delete curves[i];
    }

    studio.patch(
      item,
      {
        target: item.target,
        points,
        ...(amount > 0 && item.rounding ? { rounding: 0 } : undefined),
        curves: Object.keys(curves).length ? curves : undefined,
      },
      record,
    );
  }

  return (
    <ScrubBar
      label="Smooth"
      unit="%"
      min={0}
      max={100}
      value={current}
      defaultValue={0}
      formatValue={mixed ? () => "Mixed" : undefined}
      onChange={(n) => setSmooth(n, false)}
      onCommit={(n) => setSmooth(n, true)}
    />
  );
}

export function PointSettings(props: Props) {
  return (
    <>
      <PointPosition {...props} />
      <Smoothness {...props} />
    </>
  );
}
