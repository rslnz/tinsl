import { type Placement, supportsZones } from "../../../shared/scene/scene.js";
import { AccordionCard } from "../../ui/accordion-card.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconEye, IconEyeOff, IconScissors, IconTrash } from "../../ui/icons.js";
import { popoverStyles as menu, Popover, PopoverChevron } from "../../ui/popover.js";
import { RangeBar } from "../../ui/range-bar.js";
import { useSheet } from "../../ui/use-sheet.js";
import { Action } from "../action.js";
import s from "../canvas/geometry.module.css";
import { type ZoneControls, type ZoneEditor, zoneEditor } from "../canvas/zone-editor.js";
import type { PartHover } from "../use-editing.js";
import { hoveredIndex } from "../use-editing.js";
import { CollapsibleMap, ContourMap } from "./contour-map.js";
import css from "./inspector.module.css";
import { segmentPieces, wholeContourZones, ZoneScopeBar } from "./zone-scope.js";

function formatPct(value: number, allowHundred = false) {
  if (allowHundred && Math.abs(value - 100) < 0.05) return "100.0%";
  const normalized = (((value % 100) + 100) % 100).toFixed(1);
  return `${normalized === "100.0" ? "0.0" : normalized}%`;
}

function dividerRange(cuts: number[], closed: boolean, index: number) {
  const current = cuts[index] ?? 0;
  const left = cuts.at(index - 1) ?? 0;
  const right = cuts[(index + 1) % cuts.length] ?? 1;
  const minFrac = !closed && index === 0 ? 0 : left - Number(left >= current);
  const maxFrac = !closed && index === cuts.length - 1 ? 1 : right + Number(right <= current);
  return { minFrac, maxFrac };
}

function isReachable(stop: number, minFrac: number, maxFrac: number, closed: boolean) {
  const candidates = closed ? [stop - 1, stop, stop + 1] : [stop];
  return candidates.some((v) => v > minFrac + 1e-6 && v < maxFrac - 1e-6);
}

function PinMenu({
  label,
  align,
  model: m,
  studio,
  cut,
}: {
  label: "Start" | "End";
  align: "left" | "right";
  model: ZoneEditor;
  studio: PartHover;
  cut?: number;
}) {
  if (cut === undefined) return <span>{label}</span>;

  const pinned = m.pins[cut] ?? -1;
  const { minFrac, maxFrac } = dividerRange(m.cuts, m.closed, cut);
  const points = m.stops.flatMap((stop, idx) => {
    if (stop < 0) return [];
    if (m.pins.some((p, j) => j !== cut && p === idx)) return [];
    if (idx !== pinned && !isReachable(stop, minFrac, maxFrac, m.closed)) return [];
    return [{ idx, stop }];
  });

  if (pinned < 0 && !points.length) return <span>{label}</span>;

  const pinTitle = `Pin ${label.toLowerCase()} to point`;
  return (
    <span className={css.pinTrigger} data-pinned={pinned >= 0}>
      <Popover
        title={pinTitle}
        align={align}
        focusOptions
        onDismiss={() => studio.setHoveredPart(null)}
        trigger={(trigger) => (
          <Button {...trigger} quiet className={css.pinBtn} aria-label={pinTitle} title={pinTitle}>
            {pinned >= 0 ? `${label} · Pt ${pinned + 1}` : label}
            <PopoverChevron />
          </Button>
        )}
      >
        {(close) => (
          <>
            {points.map(({ idx, stop }) => (
              <Action
                key={idx}
                icon={null}
                end={<small className={s.coordinates}>{formatPct(stop * 100)}</small>}
                aria-pressed={pinned === idx}
                {...studio.partEvents(`stop:${idx}`)}
                onClick={() => {
                  studio.setHoveredPart(null);
                  m.pin(cut, idx);
                  close();
                }}
              >
                Point {idx + 1}
              </Action>
            ))}
            {pinned >= 0 && (
              <>
                {points.length > 0 && <div className={menu.divider} />}
                <Action
                  icon={null}
                  onClick={() => {
                    m.pin(cut, -1);
                    close();
                  }}
                >
                  Unpin
                </Action>
              </>
            )}
          </>
        )}
      </Popover>
    </span>
  );
}

function ZoneRangeSlider({
  model: m,
  studio,
  zoneIndex,
}: {
  model: ZoneEditor;
  studio: PartHover;
  zoneIndex: number;
}) {
  const row = m.rows[zoneIndex];
  if (!row) return null;

  const count = m.rows.length;
  const bounds = m.boundaries(zoneIndex);
  const startFrac = row.start;
  const endFrac = row.start + row.length;
  const prevLen = m.rows[(zoneIndex - 1 + count) % count]?.length ?? 0;
  const nextLen = m.rows[(zoneIndex + 1) % count]?.length ?? 0;
  const lowFrac = bounds.start === undefined ? 0 : startFrac - prevLen;
  const highFrac = bounds.end === undefined ? 1 : endFrac + nextLen;

  const start = Math.round(startFrac * 1000) / 10;
  const end = Math.round(endFrac * 1000) / 10;
  const startMin =
    bounds.start === undefined ? 0 : Math.min(start, Math.floor(lowFrac * 1000) / 10 + 0.1);
  const endMax =
    bounds.end === undefined ? 100 : Math.max(end, Math.ceil(highFrac * 1000) / 10 - 0.1);

  return (
    <RangeBar
      min={lowFrac * 100}
      max={highFrac * 100}
      step={0.1}
      wrapMod={m.closed ? 100 : undefined}
      start={start}
      end={end}
      startMin={startMin}
      endMax={endMax}
      startDisabled={bounds.start === undefined}
      endDisabled={bounds.end === undefined}
      formatStart={(v) => formatPct(v)}
      formatEnd={(v) => formatPct(v, !m.closed)}
      startNote={
        <PinMenu label="Start" align="left" model={m} studio={studio} cut={bounds.start} />
      }
      endNote={<PinMenu label="End" align="right" model={m} studio={studio} cut={bounds.end} />}
      onChange={(handle, v, commit) => {
        const cut = handle === "start" ? bounds.start : bounds.end;
        if (cut !== undefined) m.move(cut, v / 100, commit);
      }}
      onActiveHandle={(handle) => {
        const cut = handle === "start" ? bounds.start : handle === "end" ? bounds.end : undefined;
        studio.setHoveredPart(cut !== undefined ? `cut:${cut}` : null);
      }}
    />
  );
}

function ZoneMap({
  item,
  studio,
  model: m,
  highlighted,
}: {
  item: Placement;
  studio: ZoneControls;
  model: ZoneEditor;
  highlighted?: number[];
}) {
  if (m.metric.total <= 0) return null;
  const hovered = hoveredIndex(studio.hoveredPart, "stop:");
  const hoveredCut = hoveredIndex(studio.hoveredPart, "cut:");
  const whole = !m.selected.length;
  const single = m.selected.length === 1 ? m.selected[0] : undefined;
  const singleBounds = single !== undefined ? m.boundaries(single) : undefined;

  const zones = segmentPieces(m).map((seg, i) => ({
    ...seg,
    active: whole || m.isSelected(i),
    hovered: studio.hoveredPart === i || studio.hoveredPart === "entire",
    label: m.label(i),
    onSelect: (shift: boolean) => m.pick(i, shift),
  }));

  const dividers = m.cuts.map((cut, i) => ({
    key: i,
    pos: m.metric.at(cut * m.metric.total),
    active:
      whole || (singleBounds !== undefined && (i === singleBounds.start || i === singleBounds.end)),
    hovered: hoveredCut === i,
  }));

  return (
    <ContourMap
      item={item}
      size={studio.canvasSize}
      points={item.points ? { coords: item.points, highlighted, hovered } : undefined}
      zones={zones}
      dividers={dividers}
      showDirection={single !== undefined}
    />
  );
}

function ZoneActions({ model: m, single }: { model: ZoneEditor; single?: number }) {
  const singleHidden = single !== undefined && m.hidden(single);

  if (!m.rows.length) {
    return (
      <IconButton
        quiet
        title={m.hasCorners ? "Split at corners" : "Split"}
        disabled={!m.units}
        onClick={() => (m.hasCorners ? m.split() : m.add())}
      >
        <IconScissors size={14} />
      </IconButton>
    );
  }

  return (
    <>
      <IconButton quiet title="Split segment" disabled={!m.units} onClick={() => m.add(single)}>
        <IconScissors size={14} />
      </IconButton>
      {single !== undefined ? (
        <>
          <IconButton
            quiet
            title={singleHidden ? "Show segment" : "Hide segment"}
            onClick={() => m.toggle(single)}
          >
            {singleHidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
          </IconButton>
          <IconButton quiet danger title="Delete segment" onClick={() => m.removeZone(single)}>
            <IconTrash size={14} />
          </IconButton>
        </>
      ) : (
        m.selected.length === 0 && (
          <IconButton quiet danger title="Merge all segments" onClick={m.mergeAll}>
            <IconTrash size={14} />
          </IconButton>
        )
      )}
    </>
  );
}

export function SegmentsCard({ studio }: { studio: ZoneControls }) {
  const compact = useSheet();
  const { item, style } = studio;
  if (!item || !supportsZones(style)) return null;

  const m = zoneEditor(studio, item, style);
  const single = m.selected.length === 1 ? m.selected[0] : undefined;
  const singleBounds = single !== undefined ? m.boundaries(single) : undefined;

  const pinnedPoints = singleBounds
    ? [singleBounds.start, singleBounds.end]
        .map((cut) => (cut !== undefined ? (m.pins[cut] ?? -1) : -1))
        .filter((p) => p >= 0)
    : undefined;

  const wholeZones = !m.rows.length
    ? wholeContourZones(m).map((z) => ({
        ...z,
        label: "All",
        hovered: studio.hoveredPart === "entire",
      }))
    : undefined;

  return (
    <AccordionCard
      title="Segments"
      defaultOpen={m.rows.length > 0}
      forceOpen={!compact && (m.selected.length > 0 || studio.selection?.edit === "zones")}
      summary={m.rows.length ? `${m.rows.length} segs` : "Off"}
    >
      <div className={css.selectorRow}>
        <ZoneScopeBar studio={studio} model={m} inline showReset={false} />
        <ZoneActions model={m} single={single} />
      </div>
      <CollapsibleMap
        storageKey="map:segments"
        action={
          m.rows.length > 0 ? (
            <button
              type="button"
              className={css.allBtn}
              aria-pressed={!m.selected.length}
              title="Select whole contour"
              {...studio.partEvents("entire")}
              onClick={() => m.pick(undefined)}
            >
              All · {m.rows.length}
            </button>
          ) : undefined
        }
      >
        {!m.rows.length ? (
          <ContourMap
            item={item}
            size={studio.canvasSize}
            zones={wholeZones?.length ? wholeZones : undefined}
            showDirection={false}
          />
        ) : (
          <ZoneMap item={item} studio={studio} model={m} highlighted={pinnedPoints} />
        )}
      </CollapsibleMap>
      {single !== undefined && (
        <ZoneRangeSlider key={single} model={m} studio={studio} zoneIndex={single} />
      )}
    </AccordionCard>
  );
}
