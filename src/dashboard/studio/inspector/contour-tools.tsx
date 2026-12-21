import { type ReactNode, useState } from "react";
import { ellipse } from "../../../shared/geometry/bezier.js";
import { contourLimits } from "../../../shared/geometry/contain.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { rotateTo, shapeExtent } from "../../../shared/geometry/transform-path.js";
import {
  bounds,
  H,
  type Placement,
  requiresClosedShape,
  supportsZones,
  W,
} from "../../../shared/scene/scene.js";
import { aspectOf, type Preset, preset } from "../../../shared/widget/contour.js";
import { cornerStops } from "../../../shared/zones/anchors.js";
import { splitCorners } from "../../../shared/zones/dividers.js";
import { selectShape } from "../../frame-selection.js";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { FieldRow } from "../../ui/field-row.js";
import { IconCircle, IconFrame, IconMore, IconSmoothCurve } from "../../ui/icons.js";
import { Popover } from "../../ui/popover.js";
import { Action } from "../action.js";
import type { Studio } from "../use-studio.js";
import css from "./inspector.module.css";
import { TransformFields } from "./transform-fields.js";
import { RotationField } from "./transform-input.js";

interface Props {
  studio: Studio;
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
    return {
      points: [
        [x1, cy],
        [x2, cy],
      ],
      closed: false,
      rounding: 0,
      joinAnchor: undefined,
    };
  }

  const nextW = bw < 1 ? Math.min(W, Math.max(bh, W * 0.4)) : bw;
  const nextH = bh < 1 ? Math.min(H, Math.max(bw * 0.5, H * 0.4)) : bh;

  if (kind === "circle") {
    const pxW = (nextW / W) * size.width;
    const pxH = (nextH / H) * size.height;
    const diameter = Math.min(pxW, pxH, size.width, size.height);
    const rw = ((diameter / size.width) * W) / 2;
    const rh = ((diameter / size.height) * H) / 2;
    const x = Math.max(0, Math.min(W - rw * 2, cx - rw));
    const y = Math.max(0, Math.min(H - rh * 2, cy - rh));
    return ellipse([x, y, rw * 2, rh * 2]);
  }

  const x = Math.max(0, Math.min(W - nextW, cx - nextW / 2));
  const y = Math.max(0, Math.min(H - nextH, cy - nextH / 2));
  return {
    points: [
      [x, y],
      [x + nextW, y],
      [x + nextW, y + nextH],
      [x, y + nextH],
    ],
    closed: true,
    rounding: 0,
    joinAnchor: undefined,
  };
}

export function ContourTransform({ item, size, studio }: Props) {
  const points = item.points;
  const [confirmKind, setConfirmKind] = useState<Preset | null>(null);
  const current = detectPreset(item);
  const paths = !requiresClosedShape(item, studio.project);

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
    let nextStyle: typeof studio.style;

    if (kind === "rectangle" && supportsZones(studio.style) && !studio.style.dividers) {
      const updated = { ...item, ...patch };
      const stops = cornerStops(updated, size);
      if (stops.filter((n) => n >= 0).length >= 2) {
        nextStyle = splitCorners(studio.style, true, stops);
      }
    }

    studio.patch(item, patch, true, nextStyle);

    if (inShape) studio.select(selectShape(item.id));
  }

  function requestPreset(kind: Preset) {
    if (current || !points?.length) {
      applyPreset(kind);
      return;
    }

    setConfirmKind(kind);
  }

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

  const presetMenu = (
    <Popover
      trigger={<IconMore size={15} />}
      triggerLabel="Replace shape"
      triggerIcon
      triggerQuiet
      align="right"
      focusOptions
    >
      {(close) => (
        <>
          {paths && option("line", "Replace with Line", <IconSmoothCurve />, close)}
          {option("rectangle", "Replace with Frame", <IconFrame />, close)}
          {option("circle", "Replace with Circle", <IconCircle />, close)}
        </>
      )}
    </Popover>
  );

  if (!points) return <FieldRow label="Shape">{presetMenu}</FieldRow>;

  const angle = studio.previewRotation ?? item.rotation ?? 0;
  const contain = Boolean(
    (studio.layout && !studio.layout.auto && studio.layout.contain) ||
      (!studio.layout && item.contain),
  );
  function rotate(degrees: number, commit: boolean) {
    const patch = contain
      ? contourLimits(
          item,
          studio.project,
          size,
          studio.layout ? undefined : item.target.box,
        ).rotate(degrees)
      : rotateTo(item, size, degrees);
    studio.patch(item, patch, commit);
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
      actions={presetMenu}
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

      <TransformFields
        item={item}
        size={size}
        contain={contain}
        change={(delta, record) => studio.patch(item, delta, record)}
      />

      {(points.length >= 3 || item.curves) && <RotationField value={angle} update={rotate} />}
    </AccordionCard>
  );
}
