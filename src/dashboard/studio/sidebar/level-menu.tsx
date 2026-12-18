import { custom, type Placement, type Source } from "../../../shared/scene/scene.js";
import { IconArrowDown, IconArrowUp, IconCheck } from "../../ui/icons.js";
import { Action } from "../action.js";
import { levels } from "./placement.js";

export function LevelMenu({
  sources,
  item,
  patch,
  close,
}: {
  sources: Source[];
  item: Placement;
  patch: (item: Placement, change: Partial<Placement>) => void;
  close: () => void;
}) {
  const { target, level } = item;

  const options = levels(sources);

  const relative = !custom(target) && target.id !== "screen";
  const above = relative ? target.z + 1 : (options[0]?.[0] ?? 1);
  const below = relative ? target.z - 1 : 1;

  const option = (value: number, label: string, Icon: typeof IconArrowUp) => (
    <Action
      key={value}
      icon={<Icon />}
      aria-pressed={value === level}
      end={value === level && <IconCheck size={14} />}
      onClick={() => {
        close();

        if (value === level) return;

        const layerAnchor =
          !relative && value === below ? sources.find((src) => src.z === value - 1)?.id : undefined;
        patch(item, { level: value, layerAnchor });
      }}
    >
      {label}
    </Action>
  );

  return (
    <>
      {option(above, relative ? "Above source" : "Foreground", IconArrowUp)}
      {below >= 1 &&
        below !== above &&
        option(below, relative ? "Behind source" : "Above background", IconArrowDown)}
    </>
  );
}
