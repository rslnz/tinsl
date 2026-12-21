import { supportsZones } from "../../../shared/scene/scene.js";
import { multiSelect } from "../../frame-selection.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconCheck, IconEye, IconEyeOff, IconPlus, IconTrash } from "../../ui/icons.js";
import { popoverStyles as menu, Popover } from "../../ui/popover.js";
import { Action } from "../action.js";
import s from "../canvas/geometry.module.css";
import { type ZoneEditor, zoneEditor } from "../canvas/zone-editor.js";
import type { Studio } from "../use-studio.js";
import css from "./inspector.module.css";

function ScopeMenu({
  model,
  studio,
  close,
}: {
  model: ZoneEditor;
  studio: Studio;
  close: () => void;
}) {
  const whole = !model.selected.length;
  const hasZones = model.rows.length > 0;

  return (
    <div className={css.scopeMenu}>
      <div className={s.zoneRow} data-active={whole}>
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
          <span>All</span>
        </button>
      </div>

      {hasZones && (
        <>
          <div className={menu.divider} />
          <fieldset className={css.scopeList} aria-label="Segments">
            {Array.from(model.rows.keys(), (i) => {
              const active = model.selected.includes(i);
              const hidden = model.hidden(i);
              const custom = model.customized(i);
              const name = model.label(i);

              return (
                <div
                  key={i}
                  className={s.zoneRow}
                  data-active={active}
                  data-hidden={hidden}
                  {...studio.partEvents(i)}
                >
                  <label className={css.scopeCheck}>
                    <input
                      type="checkbox"
                      className={css.scopeInput}
                      checked={active}
                      aria-label={`Toggle ${name}`}
                      onChange={() => model.pick(i, true)}
                    />
                    <span className={css.scopeBox} aria-hidden="true">
                      {active && <IconCheck size={10} />}
                    </span>
                  </label>
                  <button
                    type="button"
                    className={`${s.label} ${css.scopeLabel}`}
                    aria-pressed={active}
                    title="Click to select · Cmd/Ctrl or Shift+click to select multiple"
                    onClick={(event) => {
                      const multi = multiSelect(event);
                      model.pick(i, multi);
                      if (!multi) close();
                    }}
                  >
                    <span>{name}</span>
                    {custom && <span className={css.scopeDot} title="Custom settings" />}
                  </button>
                  <IconButton
                    quiet
                    title={hidden ? `Show ${name}` : `Hide ${name}`}
                    aria-label={hidden ? `Show ${name}` : `Hide ${name}`}
                    onClick={() => model.toggle(i)}
                  >
                    {hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                  </IconButton>
                </div>
              );
            })}
          </fieldset>
        </>
      )}

      <div className={menu.divider} />
      {!hasZones && (
        <Action
          icon={<IconPlus size={14} />}
          disabled={!model.units}
          onClick={() => {
            close();
            if (model.hasCorners) model.split();
            else model.add();
          }}
        >
          {model.hasCorners ? "Split at corners" : "Split"}
        </Action>
      )}
      {hasZones && (
        <Action
          danger
          icon={<IconTrash size={15} />}
          onClick={() => {
            close();
            model.mergeAll();
          }}
        >
          Merge all
        </Action>
      )}
    </div>
  );
}

export function ZoneScopeBar({ studio }: { studio: Studio }) {
  const { item, style } = studio;
  if (!item || !supportsZones(style)) return null;

  const model = zoneEditor(studio, item, style);
  const hasZones = model.rows.length > 0;
  const single = model.selected.length === 1 ? model.selected[0] : undefined;
  const scoped = model.selected.length > 0;

  const hidden = single !== undefined && model.hidden(single);
  const triggerText =
    single !== undefined
      ? hidden
        ? `${model.label(single)} · Hidden`
        : model.label(single)
      : scoped
        ? `${model.selected.length} segments`
        : hasZones
          ? `All · ${model.rows.length} segments`
          : "All";

  return (
    <div className={css.scopeBar} data-scoped={scoped}>
      <Popover
        wrapClassName={css.scopeTriggerWrap}
        align="left"
        matchWidth
        triggerQuiet
        triggerChevron
        triggerClassName={css.scopeTrigger}
        triggerLabel={`Editing scope: ${triggerText}`}
        trigger={triggerText}
        focusOptions
        onDismiss={() => studio.setHoveredPart(null)}
      >
        {(close) => <ScopeMenu model={model} studio={studio} close={close} />}
      </Popover>
    </div>
  );
}
