import { type ReactNode, useContext, useState } from "react";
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
import { CoordinateContext } from "./coordinate-context.js";
import { type coordinateSpace, shapeDimensions } from "./coordinates.js";
import css from "./inspector.module.css";
import { ShapeUnits } from "./shape-units.js";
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

function isRectanglePoints(points: [number, number][], aspect = 1) {
  if (points.length !== 4) return false;
  const [a, b, c, d] = points as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
  const dist = (p: [number, number], q: [number, number]) =>
    Math.hypot((p[0] - q[0]) * aspect, p[1] - q[1]);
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
  if (closed && !curves && isRectanglePoints(points, item.aspect)) return "rectangle";
}

function shapeSummary(
  item: Placement,
  dimensions: ReturnType<typeof shapeDimensions>,
  space: ReturnType<typeof coordinateSpace>,
) {
  const { points } = item;
  if (!points?.length) return;
  const kind = detectPreset(item);
  if (!kind) return `Custom · ${points.length} pts`;

  const { width, height, line } = dimensions;
  const dims = line
    ? space.width.display(line.length)
    : `${space.width.display(width)} × ${space.height.display(height)}`;
  return `${PRESET_LABELS[kind]} · ${dims}${space.unit}`;
}

function presetInBounds(kind: Preset, item: Placement, size: Video): Partial<Placement> {
  if (!item.points?.length) return preset(kind, size);

  const [bx, by, bw, bh] = bounds(shapeExtent(item.points, item.curves, item.closed));
  if (bw < 1 && bh < 1) return preset(kind, size);

  const cx = bx + bw / 2;
  const cy = by + bh / 2;

  if (kind === "line") {
    const width = bw < 1 ? W * 0.5 : bw;
    return presetInBox("line", [cx - width / 2, cy, width, 0], size);
  }

  const nextW = bw < 1 ? Math.min(W, Math.max(bh, W * 0.4)) : bw;
  const nextH = bh < 1 ? Math.min(H, Math.max(bw * 0.5, H * 0.4)) : bh;
  return presetInBox(kind, [cx - nextW / 2, cy - nextH / 2, nextW, nextH], size);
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
  const space = useContext(CoordinateContext);
  if (!points?.length || !space) return null;

  const dimensions = shapeDimensions(item, size);
  const angle = studio.previewRotation ?? item.rotation ?? 0;

  function patchShape(delta: Partial<Placement>, commit?: boolean) {
    const withClosed =
      !studio.item?.points?.length && "points" in delta && !("closed" in delta)
        ? { ...delta, closed: item.closed }
        : delta;
    studio.patch(item, withClosed, commit);
  }

  function rotate(degrees: number, commit: boolean) {
    patchShape(rotateTo(item, size, degrees), commit);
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
      summary={shapeSummary(item, dimensions, space)}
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

      <ShapeUnits />
      <TransformFields item={item} size={size} dimensions={dimensions} change={patchShape} />

      {(points.length >= 3 || item.curves) && <RotationField value={angle} update={rotate} />}

      {canToggleClosed && (
        <FieldRow label="Closed path">
          <Switch label="Closed path" checked={Boolean(item.closed)} onChange={setClosed} />
        </FieldRow>
      )}
    </AccordionCard>
  );
}
