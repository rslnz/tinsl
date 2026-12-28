import { useRef } from "react";
import { smoothHandles } from "../../../shared/geometry/bezier.js";
import { canRound } from "../../../shared/geometry/corners.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { bounds, H, type Placement, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import type { ShapeEditor } from "../shape-editor.js";
import { MAX_EXTENT } from "./coordinates.js";
import s from "./panels.module.css";
import { TransformInput } from "./transform-input.js";

function patchSmooth(
  editor: ShapeEditor,
  item: Placement,
  points: Point2D[],
  targets: readonly number[],
  amount: number,
  record: boolean,
) {
  const closed = Boolean(item.closed);
  const curves = { ...item.curves };
  for (const i of targets) {
    const next = amount > 0 ? smoothHandles(points, i, closed, amount) : undefined;
    if (next) curves[i] = next;
    else delete curves[i];
  }

  editor.patch(
    {
      target: item.target,
      points,
      ...(amount > 0 && item.rounding ? { rounding: 0 } : undefined),
      curves: Object.keys(curves).length ? curves : undefined,
    },
    record,
  );
}

export function useCorners(editor: ShapeEditor) {
  const { item } = editor;
  const points = item?.points;
  const chosen = editor.vertices ?? [];
  const last = useRef<{ key: string; index: number; at: number } | undefined>(undefined);
  const key = [item?.id, points?.length, item?.closed, item?.hidden].join(":");

  function set(vertices: number[]) {
    if (!item) return;
    editor.selectVertices(vertices);
  }

  const minimum = editor.minimumPoints;
  const canRemove = (points?.length ?? 0) - Math.max(1, chosen.length) >= minimum;

  function remove(index: number) {
    if (canRemove && points) editor.removeVertices(chosen.length > 1 ? chosen : [index]);
  }

  function toggle(index: number) {
    set(chosen.includes(index) ? chosen.filter((i) => i !== index) : [...chosen, index]);
  }

  function toggleSmooth(index: number) {
    if (!item || !points || !canRound(index, points.length, !!item.closed)) return;
    patchSmooth(editor, item, points, [index], item.curves?.[index] ? 0 : 100, true);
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

  function chooseAll() {
    last.current = undefined;
    if (points?.length) set(points.map((_, i) => i));
  }

  return { editor, chosen, choose, focus, chooseAll, remove, canRemove };
}

export type CornersControl = ReturnType<typeof useCorners>;

interface Props {
  editor: ShapeEditor;
  control: CornersControl;
  size: Video;
}

function PointPosition({ editor, size, control }: Props) {
  const points = editor.item?.points;
  if (!points) return null;

  const selected = new Set(control.chosen);
  const box = bounds(points.filter((_, i) => selected.has(i)));

  const field = (axis: 0 | 1) => {
    const label = axis === 0 ? "X" : "Y";
    const extent = axis === 0 ? size.width : size.height;
    const ratio = extent / (axis === 0 ? W : H);
    const value = box[axis] * ratio;

    const update = (next: number, record: boolean) => {
      const moved = points.map((point, i) => {
        if (!selected.has(i)) return point;
        const copy: typeof point = [...point];
        copy[axis] += next / ratio - box[axis];
        return copy;
      });

      editor.setPoints(moved, record);
    };

    return (
      <TransformInput
        axis={axis === 0 ? "x" : "y"}
        label={label}
        value={value}
        min={-MAX_EXTENT}
        max={MAX_EXTENT}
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

function Smoothness({ control, editor }: Props) {
  const item = editor.item;
  const points = item?.points;
  if (!item || !points) return null;

  const closed = Boolean(item.closed);
  const valid = control.chosen.filter((i) => canRound(i, points.length, closed));
  const first = valid[0];
  if (first === undefined) return null;

  const tensionOf = (i: number) => {
    const h = item.curves?.[i];
    return h ? Math.round(h.tension ?? 100) : 0;
  };

  const current = tensionOf(first);
  const mixed = valid.some((i) => tensionOf(i) !== current);

  return (
    <ScrubBar
      label="Smooth"
      unit="%"
      min={0}
      max={100}
      value={current}
      defaultValue={0}
      formatValue={mixed ? () => "Mixed" : undefined}
      onChange={(n) => patchSmooth(editor, item, points, valid, n, false)}
      onCommit={(n) => patchSmooth(editor, item, points, valid, n, true)}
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
