import { supportsZones } from "../../../shared/scene/scene.js";
import { pieces } from "../../../shared/zones/zones.js";
import styles from "../../inspectors/inspectors.module.css";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconCheck, IconReset, IconScissors, IconTrash } from "../../ui/icons.js";
import { popoverStyles as menu, Popover } from "../../ui/popover.js";
import { RangeBar } from "../../ui/range-bar.js";
import { Action } from "../action.js";
import s from "../canvas/geometry.module.css";
import { type ZoneEditor, zoneEditor } from "../canvas/zone-editor.js";
import { hoveredIndex } from "../use-editing.js";
import type { Studio } from "../use-studio.js";
import { ContourMap } from "./contour-map.js";
import css from "./inspector.module.css";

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
  const curPct = Math.round(current * 1000) / 10;
  const minPct = Math.min(curPct, Math.floor(minFrac * 1000) / 10 + 0.1);
  const maxPct = Math.max(curPct, Math.ceil(maxFrac * 1000) / 10 - 0.1);

  return { curPct, minPct, maxPct, minFrac, maxFrac };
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
  studio: Studio;
  cut?: number;
}) {
  if (cut === undefined) return null;

  const pinned = m.pins[cut] ?? -1;
  const { minFrac, maxFrac } = dividerRange(m.cuts, m.closed, cut);
  const points = m.stops.flatMap((stop, idx) => {
    if (stop < 0) return [];
    if (m.pins.some((p, j) => j !== cut && p === idx)) return [];
    if (idx !== pinned && !isReachable(stop, minFrac, maxFrac, m.closed)) return [];
    return [{ idx, stop }];
  });

  if (pinned < 0 && !points.length) return null;

  return (
    <span className={css.pinTrigger} data-pinned={pinned >= 0}>
      <Popover
        trigger={pinned >= 0 ? `Point ${pinned + 1}` : "Pin"}
        triggerLabel={`Pin ${label.toLowerCase()} to point`}
        triggerQuiet
        triggerChevron
        triggerClassName={css.pinBtn}
        align={align}
        focusOptions
        onDismiss={() => studio.setHoveredPart(null)}
      >
        {(close) => (
          <>
            {points.map(({ idx, stop }) => (
              <Action
                key={idx}
                icon={pinned === idx ? <IconCheck size={14} /> : null}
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

function hoveredStopIndex(studio: Studio) {
  return hoveredIndex(studio.hoveredPart, "stop:");
}

function hoveredCutIndex(studio: Studio) {
  return hoveredIndex(studio.hoveredPart, "cut:");
}

function ZoneRangeSlider({
  model: m,
  studio,
  zoneIndex,
}: {
  model: ZoneEditor;
  studio: Studio;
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
      onChangeStart={(v) => {
        if (bounds.start !== undefined) m.move(bounds.start, v / 100, false);
      }}
      onCommitStart={(v) => {
        if (bounds.start !== undefined) m.move(bounds.start, v / 100, true);
      }}
      onChangeEnd={(v) => {
        if (bounds.end !== undefined) m.move(bounds.end, v / 100, false);
      }}
      onCommitEnd={(v) => {
        if (bounds.end !== undefined) m.move(bounds.end, v / 100, true);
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
  item: NonNullable<Studio["item"]>;
  studio: Studio;
  model: ZoneEditor;
  highlighted?: number[];
}) {
  if (m.metric.total <= 0) return null;
  const hovered = hoveredStopIndex(studio);
  const hoveredCut = hoveredCutIndex(studio);
  const whole = !m.selected.length;
  const single = m.selected.length === 1 ? m.selected[0] : undefined;
  const singleBounds = single !== undefined ? m.boundaries(single) : undefined;

  const zones = Array.from(m.rows.entries(), ([i, row]) => {
    const active = whole || m.selected.includes(i);
    const segs = pieces(row, 1, m.closed).map(([a, b]) =>
      m.metric.slice([a * m.metric.total, b * m.metric.total]),
    );
    return {
      pieces: segs,
      active,
      hidden: m.hidden(i),
      label: m.label(i),
      onSelect: (shift: boolean) => m.pick(i, shift),
    };
  });

  const dividers = m.cuts.map((cut, i) => ({
    key: cut,
    pos: m.metric.at(cut * m.metric.total),
    active:
      whole || (singleBounds !== undefined && (i === singleBounds.start || i === singleBounds.end)),
    hovered: hoveredCut === i,
  }));

  return (
    <div className={css.mapRow}>
      <ContourMap
        item={item}
        size={studio.canvasSize}
        points={item.points ? { coords: item.points, highlighted, hovered } : undefined}
        zones={zones}
        dividers={dividers}
        showDirection={single !== undefined}
      />
      <button
        type="button"
        className={css.allBtn}
        aria-pressed={whole}
        title="Select whole garland"
        {...studio.partEvents("entire")}
        onClick={() => m.pick(undefined)}
      >
        All
      </button>
      {single !== undefined && (
        <div className={css.mapActions}>
          <IconButton quiet title="Split segment" disabled={!m.units} onClick={() => m.add(single)}>
            <IconScissors size={14} />
          </IconButton>
          <IconButton quiet danger title="Delete segment" onClick={() => m.removeZone(single)}>
            <IconTrash size={14} />
          </IconButton>
        </div>
      )}
    </div>
  );
}

export function ZoneRangeCard({ studio, compact }: { studio: Studio; compact?: boolean }) {
  const { item, style } = studio;
  if (!item || !supportsZones(style)) return null;

  const m = zoneEditor(studio, item, style);
  if (!m.rows.length || (compact && !m.selected.length)) return null;

  const single = m.selected.length === 1 ? m.selected[0] : undefined;
  const singleBounds = single !== undefined ? m.boundaries(single) : undefined;
  const pinnedPoints = singleBounds
    ? [singleBounds.start, singleBounds.end]
        .map((cut) => (cut !== undefined ? (m.pins[cut] ?? -1) : -1))
        .filter((p) => p >= 0)
    : undefined;

  return (
    <div className={css.segmentBlock}>
      <ZoneMap item={item} studio={studio} model={m} highlighted={pinnedPoints} />

      {single !== undefined && <ZoneRangeSlider model={m} studio={studio} zoneIndex={single} />}
      {style.kind === "lighting" && m.selected.length > 0 && (
        <div className={styles.styleHead}>
          <span>Style</span>
          <Button className={styles.styleReset} disabled={!m.hasCustom} onClick={m.resetStyle}>
            <IconReset size={13} />
            Reset
          </Button>
        </div>
      )}
    </div>
  );
}

export { ZoneScopeBar } from "./zone-scope.js";
