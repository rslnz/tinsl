import type { DecorEffect, EffectParams } from "@tinsl/shared";
import { Card, IconButton } from "../ui/controls.js";
import {
  IconCount,
  IconDice,
  IconIcicle,
  IconPalette,
  IconSize,
  IconSnowCap,
  IconSparkles,
} from "../ui/icons.js";
import { ScrubBar } from "../ui/scrub-bar.js";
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

function readVal<K extends keyof EffectParams>(
  effect: DecorEffect,
  side: number | null,
  key: K,
): { value: EffectParams[K]; overridden: boolean } {
  if (side !== null) {
    const ov = effect.sideOverrides?.[String(side)];
    if (ov && key in ov) return { value: ov[key], overridden: true };
  }
  return { value: effect[key], overridden: false };
}

function IcicleExtraControls({
  effect,
  side,
  onUpdate,
  onResetSideKey,
}: {
  effect: DecorEffect;
  side: number | null;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}) {
  const itemCount = readVal(effect, side, "itemCount");
  const fullness = readVal(effect, side, "fullness");
  const sparkle = readVal(effect, side, "sparkle");

  return (
    <>
      <ScrubBar
        label="Count"
        icon={<IconCount size={14} />}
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
        icon={<IconSparkles size={14} />}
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

function WinterAppearanceCard({
  effect,
  side,
  isCap,
  onUpdate,
  onResetSideKey,
}: {
  effect: DecorEffect;
  side: number | null;
  isCap: boolean;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
}) {
  const colors = readVal(effect, side, "colors");
  const seed = readVal(effect, side, "seed");
  const baseColor = colors.value?.[0] ?? (isCap ? "#f1f8ff" : "#c8ecff");

  return (
    <Card title="Appearance" icon={<IconPalette size={14} />}>
      <div className={styles.row}>
        <span className={styles.rowLabel}>Tint Color</span>
        <input
          type="color"
          className={styles.colorInput}
          aria-label="Tint color"
          value={baseColor}
          onChange={(e) => onUpdate({ colors: [e.target.value] }, true)}
        />
      </div>
      <div className={styles.row}>
        <span className={styles.rowLabel}>Seed</span>
        <IconButton
          title="Randomize seed"
          onClick={() => onUpdate({ seed: Math.floor(Math.random() * 9999) }, true)}
        >
          <IconDice size={15} />
        </IconButton>
      </div>
      <ScrubBar
        label="Seed"
        value={seed.value ?? 0}
        min={0}
        max={9999}
        defaultValue={0}
        overridden={seed.overridden}
        onChange={(v) => onUpdate({ seed: v }, false)}
        onCommit={(v) => onUpdate({ seed: v }, true)}
        onResetOverride={() => onResetSideKey("seed")}
      />
    </Card>
  );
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
  const size = readVal(effect, selectedSide, "size");
  const overhang = readVal(effect, selectedSide, "overhang");
  const jitter = readVal(effect, selectedSide, "jitter");
  const defSize = isCap ? 18 : 48;
  const defJitter = isCap ? 40 : 55;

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
        icon={isCap ? <IconSnowCap size={14} /> : <IconIcicle size={14} />}
      >
        <ScrubBar
          label={isCap ? "Depth" : "Length"}
          icon={<IconSize size={14} />}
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
          <IcicleExtraControls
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

      <WinterAppearanceCard
        effect={effect}
        side={selectedSide}
        isCap={isCap}
        onUpdate={onUpdate}
        onResetSideKey={onResetSideKey}
      />
    </div>
  );
}
