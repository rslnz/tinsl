import { ICON_SIZE, IconSparkles } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";

export function TinselControls({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const fullness = readEffectValue(effect, side, "fullness");
  const sparkle = readEffectValue(effect, side, "sparkle");

  return (
    <>
      <ScrubBar
        label="Fullness"
        value={fullness.value ?? 100}
        min={50}
        max={150}
        unit="%"
        defaultValue={100}
        overridden={fullness.overridden}
        onChange={(v) => onUpdate({ fullness: v }, false)}
        onCommit={(v) => onUpdate({ fullness: v }, true)}
        onResetOverride={() => onResetSideKey("fullness")}
      />
      <ScrubBar
        label="Sparkle"
        icon={<IconSparkles size={ICON_SIZE.sm} />}
        value={sparkle.value ?? 35}
        min={0}
        max={100}
        unit="%"
        defaultValue={35}
        overridden={sparkle.overridden}
        onChange={(v) => onUpdate({ sparkle: v }, false)}
        onCommit={(v) => onUpdate({ sparkle: v }, true)}
        onResetOverride={() => onResetSideKey("sparkle")}
      />
    </>
  );
}
