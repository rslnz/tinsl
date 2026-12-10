import type { DecorEffect, EffectParams } from "../../shared/index.js";
import { Card } from "../ui/card.js";
import { FieldRow, fieldRowStyles } from "../ui/field-row.js";
import { ICON_SIZE, IconJitter, IconPalette, IconSize, IconWire } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedControl } from "../ui/seed-control.js";
import { readEffectValue } from "./effect-value.js";
import { IcicleControls } from "./icicle-controls.js";

const WINTER_SPEC = {
  cap: {
    sizeLabel: "Depth",
    defSize: 18,
    minSize: 6,
    maxSize: 200,
    defJitter: 40,
    defColor: "#f1f8ff",
  },
  icicles: {
    sizeLabel: "Length",
    defSize: 48,
    minSize: 12,
    maxSize: 180,
    defJitter: 55,
    defColor: "#c8ecff",
  },
} as const;

export interface WinterControlsProps {
  effect: DecorEffect;
  side: number | null;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}

export function WinterControls({ effect, side, onUpdate, onResetSideKey }: WinterControlsProps) {
  const isCap = effect.type === "cap";
  const spec = isCap ? WINTER_SPEC.cap : WINTER_SPEC.icicles;
  const size = readEffectValue(effect, side, "size");
  const overhang = readEffectValue(effect, side, "overhang");
  const jitter = readEffectValue(effect, side, "jitter");
  const colors = readEffectValue(effect, side, "colors");
  const seed = readEffectValue(effect, side, "seed");
  const baseColor = colors.value?.[0] ?? spec.defColor;

  return (
    <>
      <Card title="Geometry" icon={<IconSize size={ICON_SIZE.sm} />}>
        <ScrubBar
          label={spec.sizeLabel}
          icon={<IconSize size={ICON_SIZE.sm} />}
          value={size.value ?? spec.defSize}
          min={spec.minSize}
          max={spec.maxSize}
          unit="px"
          defaultValue={spec.defSize}
          overridden={size.overridden}
          onChange={(v) => onUpdate({ size: v }, false)}
          onCommit={(v) => onUpdate({ size: v }, true)}
          onResetOverride={() => onResetSideKey("size")}
        />

        {isCap ? (
          <ScrubBar
            label="Overhang"
            icon={<IconWire size={ICON_SIZE.sm} />}
            value={overhang.value ?? 35}
            min={0}
            max={100}
            unit="%"
            defaultValue={35}
            overridden={overhang.overridden}
            onChange={(v) => onUpdate({ overhang: v }, false)}
            onCommit={(v) => onUpdate({ overhang: v }, true)}
            onResetOverride={() => onResetSideKey("overhang")}
          />
        ) : (
          <IcicleControls
            effect={effect}
            side={side}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
          />
        )}

        <ScrubBar
          label="Variation"
          icon={<IconJitter size={ICON_SIZE.sm} />}
          value={jitter.value ?? spec.defJitter}
          min={0}
          max={100}
          unit="%"
          defaultValue={spec.defJitter}
          overridden={jitter.overridden}
          onChange={(v) => onUpdate({ jitter: v }, false)}
          onCommit={(v) => onUpdate({ jitter: v }, true)}
          onResetOverride={() => onResetSideKey("jitter")}
        />
      </Card>

      <Card title="Appearance" icon={<IconPalette size={ICON_SIZE.sm} />}>
        <FieldRow label="Tint Color">
          <input
            type="color"
            className={fieldRowStyles.colorInput}
            aria-label="Tint color"
            value={baseColor}
            onChange={(e) => onUpdate({ colors: [e.target.value] }, true)}
          />
        </FieldRow>
        <SeedControl
          value={seed.value ?? 0}
          overridden={seed.overridden}
          onChange={(v) => onUpdate({ seed: v }, false)}
          onCommit={(v) => onUpdate({ seed: v }, true)}
          onResetOverride={() => onResetSideKey("seed")}
        />
      </Card>
    </>
  );
}
