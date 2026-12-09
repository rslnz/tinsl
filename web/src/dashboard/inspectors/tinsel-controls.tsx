import { ICON_SIZE, IconJitter, IconLayers, IconSize, IconSparkles } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { type GarlandSubCardProps, readEffectValue } from "./effect-value.js";
import styles from "./inspectors.module.css";

export function TinselControls({ effect, side, onUpdate, onResetSideKey }: GarlandSubCardProps) {
  const size = readEffectValue(effect, side, "size");
  const jitter = readEffectValue(effect, side, "jitter");
  const fullness = readEffectValue(effect, side, "fullness");
  const sparkle = readEffectValue(effect, side, "sparkle");

  return (
    <>
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Size"
          icon={<IconSize size={ICON_SIZE.sm} />}
          value={size.value ?? 22}
          min={6}
          max={48}
          unit="px"
          defaultValue={22}
          overridden={size.overridden}
          onChange={(v) => onUpdate({ size: v }, false)}
          onCommit={(v) => onUpdate({ size: v }, true)}
          onResetOverride={() => onResetSideKey("size")}
        />
        <ScrubBar
          label="Variation"
          icon={<IconJitter size={ICON_SIZE.sm} />}
          value={jitter.value ?? 20}
          min={0}
          max={100}
          unit="%"
          defaultValue={20}
          overridden={jitter.overridden}
          onChange={(v) => onUpdate({ jitter: v }, false)}
          onCommit={(v) => onUpdate({ jitter: v }, true)}
          onResetOverride={() => onResetSideKey("jitter")}
        />
      </div>
      <div className={styles.pairGrid}>
        <ScrubBar
          label="Fullness"
          icon={<IconLayers size={ICON_SIZE.sm} />}
          value={fullness.value ?? 100}
          min={50}
          max={150}
          step={25}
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
          value={sparkle.value ?? 40}
          min={0}
          max={100}
          step={20}
          unit="%"
          defaultValue={40}
          overridden={sparkle.overridden}
          onChange={(v) => onUpdate({ sparkle: v }, false)}
          onCommit={(v) => onUpdate({ sparkle: v }, true)}
          onResetOverride={() => onResetSideKey("sparkle")}
        />
      </div>
    </>
  );
}
