import { resizeLayout, type WidgetLayout } from "../../../shared/widget/layout.js";
import { Button } from "../../ui/button.js";
import { Popover, PopoverChevron } from "../../ui/popover.js";
import { Action } from "../action.js";
import s from "./canvas-size.module.css";

interface Props {
  layout: WidgetLayout;
  change: (layout: WidgetLayout) => void;
}

const SIZE_PRESETS = [
  { label: "1080p", width: 1920, height: 1080 },
  { label: "1440p", width: 2560, height: 1440 },
  { label: "720p", width: 1280, height: 720 },
  { label: "4K", width: 3840, height: 2160 },
  { label: "Vertical", width: 1080, height: 1920 },
] as const;

export function SizePresetMenu({ layout, change }: Props) {
  const { size } = layout;

  return (
    <Popover
      align="left"
      title="Canvas size presets"
      focusOptions
      trigger={(trigger) => (
        <Button
          {...trigger}
          quiet
          className={s.presetTrigger}
          aria-label="Canvas size presets"
          title="Canvas size presets"
        >
          Size
          <PopoverChevron />
        </Button>
      )}
    >
      {(close) => (
        <div className={s.presetMenu}>
          {SIZE_PRESETS.map((preset) => {
            const active = size.width === preset.width && size.height === preset.height;
            return (
              <Action
                key={preset.label}
                icon={null}
                end={
                  <small className={s.presetDims}>
                    {preset.width} × {preset.height}
                  </small>
                }
                aria-pressed={active}
                onClick={() => {
                  if (!active) {
                    change(resizeLayout(layout, { width: preset.width, height: preset.height }));
                  }

                  close();
                }}
              >
                {preset.label}
              </Action>
            );
          })}
        </div>
      )}
    </Popover>
  );
}

export function CanvasSize({ layout, change }: Props) {
  const { size } = layout;

  function field(axis: "width" | "height") {
    const current = size[axis];

    return (
      <input
        key={axis + current}
        type="text"
        inputMode="numeric"
        aria-label={`Canvas ${axis}`}
        defaultValue={current}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.currentTarget.value = String(current);
          if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
        }}
        onBlur={({ currentTarget }) => {
          const value = Number(currentTarget.value);
          currentTarget.value = String(current);
          if (!Number.isSafeInteger(value) || value < 1 || value > 16384 || value === current)
            return;

          change(resizeLayout(layout, { ...size, [axis]: value }));
        }}
      />
    );
  }

  return (
    <div className={s.size}>
      {field("width")} × {field("height")}
    </div>
  );
}
