import type { DecorEffect, EffectParams } from "@tinsl/shared";
import { Card } from "../ui/card.js";
import { FieldRow, fieldRowStyles } from "../ui/field-row.js";
import { ICON_SIZE, IconIcicle, IconPalette, IconSize, IconSnowCap } from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedControl } from "../ui/seed-control.js";
import { readEffectValue } from "./effect-value.js";
import { IcicleControls } from "./icicle-controls.js";
import styles from "./inspectors.module.css";
import { SideScopeBar } from "./side-scope-bar.js";

export interface WinterInspectorProps {
  effect: DecorEffect;
  isEdgesTrack: boolean;
  selectedSide: number | null;
  onSelectSide: (side: number | null) => void;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
  onResetAllSides: () => void;
}

export function WinterInspector({
  effect,
  isEdgesTrack,
  selectedSide,
  onSelectSide,
  onUpdate,
  onResetSideKey,
  onResetAllSides,
}: WinterInspectorProps) {
  const isCap = effect.type === "cap";
  const size = readEffectValue(effect, selectedSide, "size");
  const overhang = readEffectValue(effect, selectedSide, "overhang");
  const jitter = readEffectValue(effect, selectedSide, "jitter");
  const colors = readEffectValue(effect, selectedSide, "colors");
  const seed = readEffectValue(effect, selectedSide, "seed");
  const defSize = isCap ? 18 : 48;
  const defJitter = isCap ? 40 : 55;
  const baseColor = colors.value?.[0] ?? (isCap ? "#f1f8ff" : "#c8ecff");

  return (
    <div className={styles.stack}>
      {isEdgesTrack ? (
        <Card>
          <SideScopeBar
            effect={effect}
            selectedSide={selectedSide}
            onSelectSide={onSelectSide}
            onResetAllSides={onResetAllSides}
          />
        </Card>
      ) : null}

      <Card
        title={isCap ? "Snow Cap" : "Icicles"}
        icon={isCap ? <IconSnowCap size={ICON_SIZE.sm} /> : <IconIcicle size={ICON_SIZE.sm} />}
      >
        <ScrubBar
          label={isCap ? "Depth" : "Length"}
          icon={<IconSize size={ICON_SIZE.sm} />}
          value={size.value ?? defSize}
          min={isCap ? 4 : 12}
          max={isCap ? 120 : 180}
          unit="px"
          defaultValue={defSize}
          overridden={size.overridden}
          onChange={(v) => onUpdate({ size: v }, false)}
          onCommit={(v) => onUpdate({ size: v }, true)}
          onResetOverride={() => onResetSideKey("size")}
        />

        {isCap ? (
          <ScrubBar
            label="Overhang"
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
            side={selectedSide}
            onUpdate={onUpdate}
            onResetSideKey={onResetSideKey}
          />
        )}

        <ScrubBar
          label="Variation"
          value={jitter.value ?? defJitter}
          min={0}
          max={100}
          unit="%"
          defaultValue={defJitter}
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
    </div>
  );
}
