import { clipsLayout, type WidgetLayout } from "../../../shared/widget/layout.js";
import { FieldRow } from "../../ui/field-row.js";
import { SegmentedControl } from "../../ui/segmented-control.js";
import { Switch } from "../../ui/switch.js";
import { CanvasSize, SizePresetMenu } from "./canvas-size.js";

interface LayoutProps {
  layout: WidgetLayout;
  configure: (next: WidgetLayout) => void;
}

export function WidgetLayoutFields({ layout, configure }: LayoutProps) {
  function resize(next: WidgetLayout) {
    if (layout.size.width === next.size.width && layout.size.height === next.size.height) return;
    configure(next);
  }

  return (
    <>
      <FieldRow label="Mode">
        <SegmentedControl
          label="Canvas mode"
          value={layout.auto ? "auto" : "fixed"}
          options={[
            { value: "auto", label: "Auto" },
            { value: "fixed", label: "Fixed" },
          ]}
          onChange={(mode) => configure({ ...layout, auto: mode === "auto" })}
        />
      </FieldRow>

      {!layout.auto && (
        <>
          <FieldRow label={<SizePresetMenu layout={layout} change={resize} />}>
            <CanvasSize layout={layout} change={resize} />
          </FieldRow>
          {layout.shape !== "line" && (
            <FieldRow label="Clip">
              <Switch
                label="Clip"
                checked={clipsLayout(layout)}
                onChange={(crop) => configure({ ...layout, crop })}
              />
            </FieldRow>
          )}
        </>
      )}
    </>
  );
}
