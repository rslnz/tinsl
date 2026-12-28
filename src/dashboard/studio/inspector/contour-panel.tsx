import { useContext } from "react";
import { divide } from "../../../shared/geometry/bezier.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { H, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { multiSelect } from "../../frame-selection.js";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconPlus, IconTrash } from "../../ui/icons.js";
import { Popover, PopoverChevron } from "../../ui/popover.js";
import { useSheet } from "../../ui/use-sheet.js";
import s from "../canvas/geometry.module.css";
import { CollapsibleMap, ContourMap } from "./contour-map.js";
import { CoordinateContext } from "./coordinate-context.js";
import { type CornersControl, PointSettings } from "./corner-tools.js";
import css from "./inspector.module.css";
import { ShapeUnits } from "./shape-units.js";

interface Props {
  corners: CornersControl;
  title?: string;
  preferenceKey?: string;
  autoOpen?: boolean;
  onClose?: () => void;
}

function pointTriggerText(chosen: number[], total: number) {
  const first = chosen[0] ?? 0;
  if (chosen.length === total && total > 1) return `All · ${total} points`;
  if (chosen.length > 1) return `${chosen.length} of ${total} points`;
  return `Point ${first + 1} of ${total}`;
}

function PointSelectPopover({
  points,
  size,
  chosen,
  allSelected,
  corners,
}: {
  points: Point2D[];
  size: Video;
  chosen: number[];
  allSelected: boolean;
  corners: CornersControl;
}) {
  const space = useContext(CoordinateContext);
  const horizontal = space?.x;
  const vertical = space?.y;
  const triggerText = pointTriggerText(chosen, points.length);
  const label = `Point: ${triggerText}`;
  return (
    <Popover
      align="left"
      matchWidth
      focusOptions
      title="Point"
      className={s.pointHeadWrap}
      onDismiss={() => corners.editor.setHoveredPart(null)}
      trigger={(trigger) => (
        <Button {...trigger} className={s.pointHeadTrigger} aria-label={label} title={label}>
          {triggerText}
          <PopoverChevron />
        </Button>
      )}
    >
      {(close) => (
        <fieldset className={s.pointMenu} aria-label="Points">
          <div className={s.pointRow} data-active={allSelected}>
            <button
              type="button"
              className={s.label}
              aria-pressed={allSelected}
              onClick={() => {
                corners.chooseAll();
                close();
              }}
            >
              <span>All</span>
              <small className={s.coordinates}>{points.length} pts</small>
            </button>
          </div>
          {Array.from(points.entries(), ([i, [x, y]]) => {
            const active = !allSelected && chosen.includes(i);
            return (
              <div
                key={i}
                className={s.pointRow}
                data-active={active}
                {...corners.editor.partEvents(i)}
              >
                <button
                  type="button"
                  className={s.label}
                  aria-pressed={active}
                  title="Click to select · Shift+click to select multiple"
                  onClick={(e) => {
                    if (multiSelect(e)) {
                      corners.choose(i, true);
                      return;
                    }

                    corners.focus(i);
                    close();
                  }}
                >
                  <span>Point {i + 1}</span>
                  <small className={s.coordinates}>
                    {horizontal?.display((x / W) * size.width)}
                    {horizontal?.unit}, {vertical?.display((y / H) * size.height)}
                    {vertical?.unit}
                  </small>
                </button>
              </div>
            );
          })}
        </fieldset>
      )}
    </Popover>
  );
}

export function PointsPanel({
  corners,
  title = "Points",
  preferenceKey = "Points",
  autoOpen = false,
  onClose,
}: Props) {
  const compact = useSheet();
  const { editor } = corners;
  const item = editor.item;
  const { canvasSize: size } = editor;
  if (!item?.points?.length) return null;

  const { points, closed } = item;
  const activeChosen = corners.chosen.length ? corners.chosen : [0];
  const activeCorners = corners.chosen.length ? corners : { ...corners, chosen: activeChosen };

  function insert() {
    const i = Math.min(activeChosen[0] ?? 0, points.length - (closed ? 1 : 2));
    const pair = divide(points, item?.curves, i);
    if (!pair) return;
    editor.setPoints([...points.slice(0, i + 1), pair.mid, ...points.slice(i + 1)]);
    corners.focus(i + 1);
  }

  const allSelected = activeChosen.length === points.length;
  const hovered = typeof editor.hoveredPart === "number" ? editor.hoveredPart : undefined;

  return (
    <AccordionCard
      title={title}
      preferenceKey={preferenceKey}
      onOpenChange={(open) => {
        if (open && !corners.chosen.length) corners.focus(0);
        if (!open) onClose?.();
      }}
      defaultOpen
      forceOpen={autoOpen || (!compact && !!editor.vertices?.length)}
      summary={`${points.length} pts`}
    >
      {compact && <ShapeUnits />}
      <div className={css.selectorRow}>
        <PointSelectPopover
          points={points}
          size={size}
          chosen={activeChosen}
          allSelected={allSelected}
          corners={corners}
        />
        <IconButton quiet title="Add point" onClick={insert}>
          <IconPlus size={14} />
        </IconButton>
        {corners.canRemove && (
          <IconButton
            quiet
            danger
            title={activeChosen.length > 1 ? "Delete points" : "Delete point"}
            onClick={() => {
              const first = Math.min(...activeChosen);
              corners.remove(first);
              corners.focus(Math.min(first, points.length - activeChosen.length - 1));
            }}
          >
            <IconTrash size={14} />
          </IconButton>
        )}
      </div>

      <CollapsibleMap
        storageKey={`map:${preferenceKey.toLowerCase()}`}
        action={
          <button
            type="button"
            className={css.allBtn}
            aria-pressed={allSelected}
            title="Select all points"
            onClick={() => (allSelected ? corners.focus(0) : corners.chooseAll())}
          >
            All · {points.length}
          </button>
        }
      >
        <ContourMap
          item={item}
          size={size}
          points={{
            coords: points,
            selected: activeChosen,
            hovered,
            onSelect: (i, multi) => (multi ? corners.choose(i, true) : corners.focus(i)),
          }}
        />
      </CollapsibleMap>

      <PointSettings
        key={activeChosen.join("-")}
        editor={editor}
        control={activeCorners}
        size={size}
      />
    </AccordionCard>
  );
}
