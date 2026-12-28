import { type PointerEvent, useMemo, useState } from "react";
import { cutoutFrame } from "../../../shared/geometry/cutouts.js";
import { movePath } from "../../../shared/geometry/path-edit.js";
import { H, type Placement, pathOf, W } from "../../../shared/scene/scene.js";
import type { Cutout } from "../../../shared/widget/cutouts.js";
import type { CutoutControls } from "../cutout-editor.js";
import { cutoutList, cutoutShape } from "../cutout-editor.js";
import { deltaToCanvas, pixelDelta } from "./coords.js";
import s from "./cutout-guide.module.css";
import type { PathPreview } from "./path-editor.js";
import { type StartCanvasDrag, startWindowDrag } from "./raf-drag.js";

function shiftCutout(world: Cutout, dx: number, dy: number): Cutout {
  return {
    ...world,
    points: movePath(world.points, null, dx, dy),
    rotationBase: world.rotationBase
      ? { ...world.rotationBase, points: movePath(world.rotationBase.points, null, dx, dy) }
      : undefined,
  };
}

interface OutlineEntry {
  cut: Cutout;
  world: Cutout;
  points: string;
}

interface OutlineDragContext {
  frame: ReturnType<typeof cutoutFrame>;
  parent: Placement;
  studio: Pick<CutoutControls, "patch" | "canvasSize">;
  preview?: (draft?: PathPreview) => void;
}

function startOutlineDrag(
  e: PointerEvent<SVGGElement>,
  { cut, world }: OutlineEntry,
  { frame, parent, studio, preview }: OutlineDragContext,
  onEnd: () => void,
): (() => void) | undefined {
  const svg = e.currentTarget.ownerSVGElement;
  if (!svg) return;
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const startX = e.clientX;
  const startY = e.clientY;
  const shifted = (ev: globalThis.PointerEvent) => {
    const [dx, dy] = deltaToCanvas(ev.clientX - startX, ev.clientY - startY, rect);
    return shiftCutout(world, ...pixelDelta(dx, dy, studio.canvasSize));
  };

  return startWindowDrag({
    pointerId: e.pointerId,
    startX,
    startY,
    onMove(ev) {
      const next = shifted(ev);
      preview?.({ points: next.points, curves: next.curves, closed: true });
    },
    onCommit(ev) {
      const local = frame.toLocal(shifted(ev));
      const cutouts = parent.cutouts?.map((entry) => (entry.id === cut.id ? local : entry));
      studio.patch(parent, { cutouts }, true);
    },
    onCleanup() {
      preview?.();
    },
    onEnd,
  });
}

function Outline({
  name,
  points,
  active,
  onHover,
  onEdit,
  onDragStart,
}: {
  name: string;
  points: string;
  active: boolean;
  onHover: (hovered: boolean) => void;
  onEdit: () => void;
  onDragStart: (e: PointerEvent<SVGGElement>) => void;
}) {
  return (
    <g data-active={active} className={s.guide}>
      <polygon points={points} vectorEffect="non-scaling-stroke" />
      {/* biome-ignore lint/a11y/useSemanticElements: HTML buttons cannot follow an SVG stroke. */}
      <g
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onEdit();
        }}
        aria-label={`Edit ${name}`}
        onPointerEnter={() => onHover(true)}
        onPointerLeave={() => onHover(false)}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.stopPropagation();
          onHover(false);
          onEdit();
          onDragStart(e);
        }}
      >
        <title>{name}</title>
        <polygon points={points} className={s.hit} vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  );
}

export function CutoutOutlines({
  startDrag,
  studio,
  excludeId,
  preview,
}: {
  studio: CutoutControls;
  startDrag: StartCanvasDrag;
  excludeId?: string;
  preview?: (draft?: PathPreview) => void;
}) {
  const [siblingHovered, setSiblingHovered] = useState<string | null>(null);
  const parent = studio.item;
  const canvasSize = studio.canvasSize;

  const cached = useMemo(() => {
    if (!parent?.cutouts?.length) return null;

    const frame = cutoutFrame(parent, canvasSize);
    const entries: OutlineEntry[] = parent.cutouts
      .filter((cut) => cut.id !== excludeId)
      .map((cut) => {
        const world = frame.toWorld(cut);
        const shape = cutoutShape(canvasSize, parent, world);
        return { cut, world, points: pathOf(shape).join(" ") };
      });

    return { frame, entries };
  }, [parent, canvasSize, excludeId]);

  if (!parent || !cached) return null;
  const list = cutoutList(studio, parent);
  const hoveredId = excludeId ? siblingHovered : list.hovered;
  const setHover = excludeId ? setSiblingHovered : list.show;
  const dragContext: OutlineDragContext = { frame: cached.frame, parent, studio, preview };

  return (
    <svg
      className={s.outline}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-label="Cutouts"
    >
      {cached.entries.map((entry) => {
        const active = hoveredId === entry.cut.id;
        if (entry.cut.hidden && !active) return null;
        return (
          <Outline
            key={entry.cut.id}
            name={entry.cut.name}
            points={entry.points}
            active={active}
            onHover={(hovered) => setHover(hovered ? entry.cut.id : null)}
            onEdit={() => list.edit(entry.cut.id)}
            onDragStart={(e) =>
              startDrag((onEnd) => startOutlineDrag(e, entry, dragContext, onEnd))
            }
          />
        );
      })}
    </svg>
  );
}
