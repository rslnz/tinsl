import { H, type Source, W } from "../../../shared/scene/scene.js";
import type { WidgetLayout } from "../../../shared/widget/layout.js";
import { Button } from "../../ui/button.js";
import { FieldRow } from "../../ui/field-row.js";
import { Switch } from "../../ui/switch.js";
import type { Studio } from "../use-studio.js";
import { CanvasSize } from "./canvas-size.js";
import s from "./widget-settings.module.css";

export function SourceSettings({ source, studio }: { source: Source; studio: Studio }) {
  const contain = studio.containFor(source);
  const pxW = Math.round((source.box[2] / W) * studio.canvasSize.width);
  const pxH = Math.round((source.box[3] / H) * studio.canvasSize.height);

  return (
    <section className={s.settings} aria-label="Source canvas settings">
      <div className={s.header}>
        <h2>Canvas</h2>
        <small>
          {pxW} × {pxH}
        </small>
      </div>

      <div className={s.rows}>
        <FieldRow label="Keep inside">
          <Switch
            label="Keep decorations inside source bounds"
            checked={contain}
            onChange={(next) => studio.setSourceContain(source, next)}
          />
        </FieldRow>
      </div>
    </section>
  );
}

export function WidgetSettings({ studio, layout }: { studio: Studio; layout: WidgetLayout }) {
  return (
    <section className={s.settings} aria-label="Canvas settings">
      <div className={s.header}>
        <h2>Canvas</h2>
        <fieldset className={s.options} aria-label="Canvas mode">
          <Button
            title="Fit visible decorations"
            quiet
            aria-pressed={layout.auto}
            onClick={() => {
              if (!layout.auto) studio.configure({ ...layout, auto: true });
            }}
          >
            Auto
          </Button>
          <Button
            title="Set fixed canvas dimensions"
            quiet
            aria-pressed={!layout.auto}
            onClick={() => {
              if (layout.auto) studio.configure({ ...layout, auto: false });
            }}
          >
            Fixed
          </Button>
        </fieldset>
      </div>

      {!layout.auto && (
        <div className={s.rows}>
          <FieldRow label="Size">
            <CanvasSize layout={layout} change={studio.configure} />
          </FieldRow>
          {layout.shape !== "line" && (
            <FieldRow label="Keep inside">
              <Switch
                label="Keep decorations inside canvas bounds"
                checked={Boolean(layout.contain)}
                onChange={(contain) => studio.configure({ ...layout, contain })}
              />
            </FieldRow>
          )}
        </div>
      )}
    </section>
  );
}
