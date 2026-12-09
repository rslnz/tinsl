import { ICON_SIZE, IconCount, IconSparkles } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";

export function IcicleControls({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const itemCount = readEffectValue(effect, side, "itemCount");
  const fullness = readEffectValue(effect, side, "fullness");
  const sparkle = readEffectValue(effect, side, "sparkle");

  return (
    <>
      <ScrubBar
        label="Count"
        icon={<IconCount size={ICON_SIZE.sm} />}
        value={itemCount.value ?? 28}
        min={4}
        max={120}
        defaultValue={28}
        overridden={itemCount.overridden}
        onChange={(v) => onUpdate({ itemCount: v }, false)}
        onCommit={(v) => onUpdate({ itemCount: v }, true)}
        onResetOverride={() => onResetSideKey("itemCount")}
      />
      <ScrubBar
        label="Thickness"
        value={fullness.value ?? 100}
        min={40}
        max={180}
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
        value={sparkle.value ?? 30}
        min={0}
        max={100}
        unit="%"
        defaultValue={30}
        overridden={sparkle.overridden}
        onChange={(v) => onUpdate({ sparkle: v }, false)}
        onCommit={(v) => onUpdate({ sparkle: v }, true)}
        onResetOverride={() => onResetSideKey("sparkle")}
      />
    </>
  );
}
