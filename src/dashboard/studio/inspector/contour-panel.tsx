import { divide } from "../../../shared/geometry/bezier.js";
import { joinPath, pathVertices } from "../../../shared/geometry/path-edit.js";
import { H, type Placement, requiresClosedShape, W } from "../../../shared/scene/scene.js";
import { multiSelect } from "../../frame-selection.js";
import { AccordionCard } from "../../ui/accordion-card.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconLink, IconPlus, IconTrash, IconUnlink } from "../../ui/icons.js";
import { Popover } from "../../ui/popover.js";
import s from "../canvas/geometry.module.css";
import type { Studio } from "../use-studio.js";
import { ContourMap } from "./contour-map.js";
import { type CornersControl, PointSettings } from "./corner-tools.js";

interface Props {
  studio: Studio;
  corners: CornersControl;
  item?: Placement;
}

function pointTriggerText(chosen: number[]) {
  const first = chosen[0] ?? 0;
  if (chosen.length > 1) return `${chosen.length} points`;
  return `Point ${first + 1}`;
}

export function PointsPanel({ studio, corners, item: explicit }: Props) {
  const item = explicit ?? studio.item;
  const { canvasSize: size } = studio;
  if (!item?.points?.length) return null;

  const { points, closed } = item;
  const canToggleClosed = points.length >= 3 && !requiresClosedShape(item, studio.project);
  const activeChosen = corners.chosen.length ? corners.chosen : [0];
  const activeCorners = corners.chosen.length ? corners : { ...corners, chosen: activeChosen };
  const singleIndex = activeChosen.length === 1 ? activeChosen[0] : undefined;

  function insert() {
    const i = Math.min(activeChosen[0] ?? 0, points.length - (closed ? 1 : 2));
    const pair = divide(points, item?.curves, i);
    if (!pair) return;
    studio.editPath([...points.slice(0, i + 1), pair.mid, ...points.slice(i + 1)]);
    corners.focus(i + 1);
  }

  function setClosed(next: boolean) {
    if (next === Boolean(closed)) return;
    studio.editPath(next ? joinPath(points, item?.joinAnchor) : pathVertices(points, true), next);
  }

  const triggerText = pointTriggerText(activeChosen);
  const hovered = typeof studio.hoveredPart === "number" ? studio.hoveredPart : undefined;

  return (
    <AccordionCard
      title="Points"
      onOpenChange={(open) => {
        if (open && !corners.chosen.length) corners.focus(0);
      }}
      defaultOpen
      summary={`${points.length} pts${closed ? " · Closed" : ""}`}
      actions={
        <>
          {canToggleClosed && (
            <IconButton
              quiet
              title={closed ? "Open path" : "Close path"}
              onClick={() => setClosed(!closed)}
            >
              {closed ? <IconLink size={15} /> : <IconUnlink size={15} />}
            </IconButton>
          )}
          <IconButton quiet title="Add point" aria-label="Add point" onClick={insert}>
            <IconPlus size={15} />
          </IconButton>
        </>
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

      <div className={s.pointHead}>
        <Popover
          align="left"
          matchWidth
          wrapClassName={s.pointHeadWrap}
          triggerChevron
          triggerClassName={s.pointHeadTrigger}
          triggerLabel={`Point: ${triggerText}`}
          trigger={triggerText}
          focusOptions
          onDismiss={() => studio.setHoveredPart(null)}
        >
          {(close) => (
            <fieldset className={s.pointMenu} aria-label="Points">
              {Array.from(points.entries(), ([i, [x, y]]) => {
                const active = activeChosen.includes(i);
                return (
                  <div
                    key={i}
                    className={s.pointRow}
                    data-active={active}
                    {...studio.partEvents(i)}
                  >
                    <button
                      type="button"
                      className={s.label}
                      aria-pressed={active}
                      title="Click to select · Cmd/Ctrl or Shift+click to select multiple"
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
                        {Math.round((x / W) * size.width)}, {Math.round((y / H) * size.height)}
                      </small>
                    </button>
                  </div>
                );
              })}
            </fieldset>
          )}
        </Popover>

        {singleIndex !== undefined && corners.canRemove && (
          <IconButton
            quiet
            danger
            className={s.pointHeadBtn}
            title="Delete point"
            onClick={() => {
              const nextIndex = Math.min(singleIndex, points.length - 2);
              corners.remove(singleIndex);
              if (nextIndex >= 0) corners.focus(nextIndex);
            }}
          >
            <IconTrash size={14} />
          </IconButton>
        )}
      </div>

      <PointSettings
        key={activeChosen.join("-")}
        studio={studio}
        control={activeCorners}
        size={size}
      />
    </AccordionCard>
  );
}
