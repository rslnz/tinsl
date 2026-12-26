import { supportsZones } from "../../../shared/scene/scene.js";
import { multiSelect } from "../../frame-selection.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconCheck, IconReset } from "../../ui/icons.js";
import { popoverStyles as menu, Popover, PopoverChevron } from "../../ui/popover.js";
import s from "../canvas/geometry.module.css";
import { type ZoneControls, type ZoneEditor, zoneEditor } from "../canvas/zone-editor.js";
import type { PartHover } from "../use-editing.js";
import css from "./inspector.module.css";
import { MiniContour, type MiniPaths, miniPaths } from "./mini-contour.js";

function formatSpan(start: number, length: number, closed: boolean) {
  const rawA = Math.round((((start * 100) % 100) + 100) % 100);
  const a = closed ? rawA % 100 : rawA;
  const endRaw = (start + length) * 100;
  const rawB =
    !closed && Math.abs(endRaw - 100) < 0.5 ? 100 : Math.round(((endRaw % 100) + 100) % 100);
  const b = closed ? rawB % 100 : rawB;
  return `${a}–${b}%`;
}

export function segmentPieces(model: ZoneEditor) {
  return model.rows.map((_, i) => ({
    pieces: model.visible(i),
    hidden: model.hidden(i),
  }));
}

export function wholeContourZones(model: ZoneEditor) {
  return model.metric.total > 0
    ? [{ pieces: [model.metric.slice([0, model.metric.total])], hidden: false, active: true }]
    : [];
}

function ScopeSegmentRow({
  index,
  row,
  paths,
  model,
  studio,
  close,
}: {
  index: number;
  row: ZoneEditor["rows"][number];
  paths: MiniPaths;
  model: ZoneEditor;
  studio: PartHover;
  close: () => void;
}) {
  const active = model.isSelected(index);
  const hidden = model.hidden(index);
  const custom = model.customized(index);
  const name = model.label(index);

  return (
    <div
      className={s.zoneRow}
      data-active={active}
      data-hidden={hidden}
      {...studio.partEvents(index)}
    >
      <label className={css.scopeCheck}>
        <input
          type="checkbox"
          className={css.scopeInput}
          checked={active}
          aria-label={`Toggle ${name}`}
          onChange={() => model.pick(index, true)}
        />
        <span className={css.scopeBox} aria-hidden="true">
          {active && <IconCheck size={10} />}
        </span>
      </label>
      <button
        type="button"
        className={`${s.label} ${css.scopeLabel}`}
        aria-pressed={active}
        title="Click to select · Shift+click to select multiple"
        onClick={(event) => {
          const multi = multiSelect(event);
          model.pick(index, multi);
          if (!multi) close();
        }}
      >
        <MiniContour paths={paths} selected={[index]} className={css.scopeMini} />
        <span>{name}</span>
        {custom && <span className={css.scopeDot} title="Custom settings" />}
        <small className={css.scopeSpan}>{formatSpan(row.start, row.length, model.closed)}</small>
      </button>
    </div>
  );
}

function ScopeMenu({
  paths,
  model,
  studio,
  close,
}: {
  paths: MiniPaths;
  model: ZoneEditor;
  studio: PartHover;
  close: () => void;
}) {
  const whole = !model.selected.length;
  const hasZones = model.rows.length > 0;

  return (
    <div className={css.scopeMenu}>
      <div className={s.zoneRow} data-active={whole} {...studio.partEvents("entire")}>
        <button
          type="button"
          className={`${s.label} ${css.scopeWhole}`}
          aria-pressed={whole}
          onClick={() => {
            model.pick(undefined);
            close();
          }}
        >
          <span className={css.scopeLead} aria-hidden="true">
            <span className={css.scopeBox} data-checked={whole}>
              {whole && <IconCheck size={10} />}
            </span>
          </span>
          <MiniContour paths={paths} className={css.scopeMini} />
          <span>All</span>
        </button>
      </div>

      {hasZones && (
        <>
          <div className={menu.divider} />
          <fieldset className={css.scopeList} aria-label="Segments">
            {Array.from(model.rows.entries(), ([i, row]) => (
              <ScopeSegmentRow
                key={i}
                index={i}
                row={row}
                paths={paths}
                model={model}
                studio={studio}
                close={close}
              />
            ))}
          </fieldset>
        </>
      )}
    </div>
  );
}

function scopeLabel(model: ZoneEditor) {
  const single = model.selected.length === 1 ? model.selected[0] : undefined;
  if (single !== undefined) {
    return model.hidden(single) ? `${model.label(single)} · Hidden` : model.label(single);
  }

  if (model.selected.length > 0) return `${model.selected.length} segments`;
  return model.rows.length > 0 ? `All · ${model.rows.length} segments` : "All";
}

export function ZoneScopeBar({
  studio,
  model: existingModel,
  inline = false,
  showReset = !inline,
}: {
  studio: ZoneControls;
  model?: ZoneEditor;
  inline?: boolean;
  showReset?: boolean;
}) {
  const { item, style } = studio;
  if (!item || !supportsZones(style)) return null;

  const model = existingModel ?? zoneEditor(studio, item, style);
  const scoped = model.selected.length > 0;
  const triggerText = scopeLabel(model);

  const paths = miniPaths(model, studio.canvasSize);
  const scopeTitle = `Editing scope: ${triggerText}`;

  return (
    <div className={css.scopeBar} data-inline={inline || undefined}>
      <Popover
        className={css.scopeTriggerWrap}
        align="left"
        matchWidth
        focusOptions
        title="Editing scope"
        onDismiss={() => studio.setHoveredPart(null)}
        trigger={(trigger) => (
          <Button
            {...trigger}
            className={css.scopeTrigger}
            aria-label={scopeTitle}
            title={scopeTitle}
          >
            <span className={css.scopeTriggerContent}>
              <MiniContour paths={paths} selected={model.selected} className={css.scopeMini} />
              <span className={css.scopeTriggerText}>{triggerText}</span>
            </span>
            <PopoverChevron />
          </Button>
        )}
      >
        {(close) => <ScopeMenu paths={paths} model={model} studio={studio} close={close} />}
      </Popover>
      {showReset && scoped && (
        <IconButton
          quiet
          title={model.hasCustom ? "Reset segment overrides" : "No segment overrides"}
          disabled={!model.hasCustom}
          onClick={model.resetStyle}
        >
          <IconReset size={15} />
        </IconButton>
      )}
    </div>
  );
}
