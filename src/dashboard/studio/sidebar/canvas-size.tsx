import { resizeLayout, type WidgetLayout } from "../../../shared/widget/layout.js";
import s from "./canvas-size.module.css";

interface Props {
  layout: WidgetLayout;
  change: (layout: WidgetLayout) => void;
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
