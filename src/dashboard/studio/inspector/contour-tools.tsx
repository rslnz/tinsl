import { type ReactNode, useState } from "react";
import { contourLimits } from "../../../shared/geometry/contain.js";
import { type Preset, preset, presetInBox } from "../../../shared/geometry/decoration-shape.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { joinPath, pathVertices } from "../../../shared/geometry/path-edit.js";
import { rotateTo, shapeExtent } from "../../../shared/geometry/transform-path.js";
import {
  aspectOf,
  bounds,
  H,
  type Placement,
  requiresClosedShape,
  W,
} from "../../../shared/scene/scene.js";
import { isPlacementContained } from "../../../shared/widget/layout.js";
import { selectShape } from "../../frame-selection.js";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { FieldRow } from "../../ui/field-row.js";
import { IconCircle, IconFrame, IconSmoothCurve } from "../../ui/icons.js";
import { MenuButton } from "../../ui/popover.js";
import { Switch } from "../../ui/switch.js";
import { Action } from "../action.js";
import { splitAtCornersIfSupported } from "../studio-commands.js";
import type { Studio } from "../use-studio.js";
import css from "./inspector.module.css";
import { TransformFields } from "./transform-fields.js";
import { RotationField } from "./transform-input.js";

interface Props {
  studio: Pick<
    Studio,
    | "editPath"
    | "patch"
    | "item"
    | "style"
    | "project"
    | "layout"
    | "previewRotation"
    | "selection"
    | "select"
    | "cancel"
  >;
  item: Placement;
  size: Video;
}

const PRESET_LABELS: Record<Preset, string> = {
  line: "Line",
  rectangle: "Frame",
  circle: "Circle",
};

function isRectanglePoints(points: [number, number][]) {
  if (points.length !== 4) return false;
  const [a, b, c, d] = points as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
  const dist = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  return (
    Math.abs(dist(a, b) - dist(c, d)) < 1 &&
    Math.abs(dist(b, c) - dist(d, a)) < 1 &&
    Math.abs(dist(a, c) - dist(b, d)) < 1
  );
}

export function detectPreset(item: Placement): Preset | undefined {
  const { points, closed, curves, lockRatio, corners, rounding } = item;
  if (!points || (corners && Object.keys(corners).length > 0)) return;
  if (points.length === 2 && !closed && !curves) return "line";
  if (closed && points.length === 4 && lockRatio && (curves || rounding === 100)) return "circle";
  if (closed && !curves && isRectanglePoints(points)) return "rectangle";
}

function shapeSummary(item: Placement, size: Video) {
  const { points } = item;
  if (!points?.length) return;
  const kind = detectPreset(item);
  if (!kind) return `Custom · ${points.length} pts`;

  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const pxW = Math.round(((Math.max(...xs) - Math.min(...xs)) / W) * size.width);
  const pxH = Math.round(((Math.max(...ys) - Math.min(...ys)) / H) * size.height);
  const dims = pxH === 0 ? `${pxW} px` : `${pxW} × ${pxH}`;
  return `${PRESET_LABELS[kind]} · ${dims}`;
}

function presetInBounds(kind: Preset, item: Placement, size: Video): Partial<Placement> {
  if (!item.points?.length) return preset(kind, size);

  const [bx, by, bw, bh] = bounds(shapeExtent(item.points, item.curves, item.closed));
  if (bw < 1 && bh < 1) return preset(kind, size);

  const cx = bx + bw / 2;
  const cy = by + bh / 2;

  if (kind === "line") {
    const x1 = bw < 1 ? Math.max(0, cx - W * 0.25) : bx;
    const x2 = bw < 1 ? Math.min(W, cx + W * 0.25) : bx + bw;
    return presetInBox("line", [x1, cy, x2 - x1, 0], size);
  }

  const nextW = bw < 1 ? Math.min(W, Math.max(bh, W * 0.4)) : bw;
  const nextH = bh < 1 ? Math.min(H, Math.max(bw * 0.5, H * 0.4)) : bh;
  const x = Math.max(0, Math.min(W - nextW, cx - nextW / 2));
  const y = Math.max(0, Math.min(H - nextH, cy - nextH / 2));
  return presetInBox(kind, [x, y, nextW, nextH], size, true);
}

function useShapePreset({ item, size, studio }: Props) {
  const points = item.points;
  const [confirmKind, setConfirmKind] = useState<Preset | null>(null);
  const current = detectPreset(item);

  function applyPreset(kind: Preset) {
    setConfirmKind(null);
    const inShape = studio.selection?.edit === "contour";
    studio.cancel();

    const patch = {
      curves: undefined,
      rotation: 0,
      rotationBase: undefined,
      lockRatio: kind === "circle",
      ...presetInBounds(kind, item, size),
      corners: undefined,
      contour: item.contour ?? item.id,
      aspect: aspectOf(size),
    };

    const nextStyle =
      kind === "rectangle" && studio.style
        ? splitAtCornersIfSupported(studio.style, { ...item, ...patch }, size)
        : undefined;

    studio.patch(item, patch, true, nextStyle !== studio.style ? nextStyle : undefined);

    if (inShape) studio.select(selectShape(item.id));
  }

  function requestPreset(kind: Preset) {
    if (current || !points?.length) {
      applyPreset(kind);
      return;
    }

    setConfirmKind(kind);
  }

  return { confirmKind, setConfirmKind, applyPreset, requestPreset };
}

function presetMenu(paths: boolean, requestPreset: (kind: Preset) => void) {
  function option(kind: Preset, label: string, icon: ReactNode, close: () => void) {
    return (
      <Action
        icon={icon}
        onClick={() => {
          close();
          requestPreset(kind);
        }}
      >
        {label}
      </Action>
    );
  }

  return (
    <MenuButton label="Replace shape">
      {(close) => (
        <>
          {paths && option("line", "Replace with Line", <IconSmoothCurve />, close)}
          {option("rectangle", "Replace with Frame", <IconFrame />, close)}
          {option("circle", "Replace with Circle", <IconCircle />, close)}
        </>
      )}
    </MenuButton>
  );
}

export function ContourTransform(props: Props) {
  const { item, size, studio } = props;
  const { points } = item;
  const { confirmKind, setConfirmKind, requestPreset, applyPreset } = useShapePreset(props);
  if (!points?.length) return null;

  const angle = studio.previewRotation ?? item.rotation ?? 0;
  const contain = isPlacementContained(studio.layout, item);

  function patchShape(delta: Partial<Placement>, commit?: boolean) {
    const withClosed =
      !studio.item?.points?.length && "points" in delta && !("closed" in delta)
        ? { ...delta, closed: item.closed }
        : delta;
    studio.patch(item, withClosed, commit);
  }

  function rotate(degrees: number, commit: boolean) {
    const patch = contain
      ? contourLimits(
          item,
          studio.project,
          size,
          studio.layout ? undefined : item.target.box,
        ).rotate(degrees)
      : rotateTo(item, size, degrees);
    patchShape(patch, commit);
  }

  const paths = !requiresClosedShape(item, studio.project);
  const canToggleClosed = points.length >= 3 && paths;

  function setClosed(next: boolean) {
    if (!points || next === Boolean(item.closed)) return;
    studio.editPath(next ? joinPath(points, item.joinAnchor) : pathVertices(points, true), next);
  }

  return (
    <AccordionCard
      title="Shape"
      defaultOpen={false}
      forceOpen={Boolean(confirmKind)}
      onOpenChange={(open) => {
        if (!open) setConfirmKind(null);
      }}
      summary={shapeSummary(item, size)}
      actions={presetMenu(paths, requestPreset)}
    >
      {confirmKind && (
        <div className={css.confirmBox} role="alert">
          <span>Replace custom shape with {PRESET_LABELS[confirmKind]}?</span>
          <div className={css.confirmActions}>
            <Button quiet onClick={() => setConfirmKind(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => applyPreset(confirmKind)}>
              Replace
            </Button>
          </div>
        </div>
      )}

      <TransformFields item={item} size={size} contain={contain} change={patchShape} />

      {(points.length >= 3 || item.curves) && <RotationField value={angle} update={rotate} />}

      {canToggleClosed && (
        <FieldRow label="Closed path">
          <Switch label="Closed path" checked={Boolean(item.closed)} onChange={setClosed} />
        </FieldRow>
      )}
    </AccordionCard>
  );
}
