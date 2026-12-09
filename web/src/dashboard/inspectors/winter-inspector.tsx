import type { DecorEffect, DecorTrack, EffectParams } from "@tinsl/shared";
import type { PasteScope } from "../state/editor-store.js";
import { Card } from "../ui/card.js";
import { FieldRow, fieldRowStyles } from "../ui/field-row.js";
import {
  ICON_SIZE,
  IconIcicle,
  IconJitter,
  IconPalette,
  IconSize,
  IconSnowCap,
  IconWire,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { ScrubBar } from "../ui/scrub-bar.js";
import { SeedControl } from "../ui/seed-control.js";
import { CopyPasteActions } from "./copy-paste-actions.js";
import { readEffectValue } from "./effect-value.js";
import { IcicleControls } from "./icicle-controls.js";
import styles from "./inspectors.module.css";
import { SideScopeBar } from "./side-scope-bar.js";

export interface WinterInspectorProps {
  track: DecorTrack;
  effect: DecorEffect;
  selectedEffectCount: number;
  selectedSide: number | null;
  hasClipboard: boolean;
  onSelectSide: (side: number | null) => void;
  onRenameEffect: (name: string) => void;
  onUpdate: (patch: Partial<EffectParams>, record?: boolean) => void;
  onResetSideKey: (key: keyof EffectParams) => void;
  onResetSide: () => void;
  onResetAllSides: () => void;
  onCopy: () => void;
  onPaste: (scope: PasteScope) => void;
}

const WINTER_SPEC = {
  cap: {
    title: "Snow Cap",
    sizeLabel: "Depth",
    defSize: 18,
    minSize: 6,
    maxSize: 200,
    defJitter: 40,
    defColor: "#f1f8ff",
  },
  icicles: {
    title: "Icicles",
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

export function WinterInspector({
  track,
  effect,
  selectedEffectCount,
  selectedSide,
  hasClipboard,
  onSelectSide,
  onRenameEffect,
  onUpdate,
  onResetSideKey,
  onResetSide,
  onResetAllSides,
  onCopy,
  onPaste,
}: WinterInspectorProps) {
  const isCap = effect.type === "cap";
  const spec = isCap ? WINTER_SPEC.cap : WINTER_SPEC.icicles;
  const title = selectedEffectCount > 1 ? `${spec.title} · ${selectedEffectCount}` : spec.title;
  const size = readEffectValue(effect, selectedSide, "size");
  const overhang = readEffectValue(effect, selectedSide, "overhang");
  const jitter = readEffectValue(effect, selectedSide, "jitter");
  const colors = readEffectValue(effect, selectedSide, "colors");
  const seed = readEffectValue(effect, selectedSide, "seed");
  const baseColor = colors.value?.[0] ?? spec.defColor;

  return (
    <div className={styles.inspectorLayout}>
      <div className={styles.inspectorHeader}>
        <div className={styles.inspectorTitleRow}>
          <div className={styles.inspectorTitle}>
            {isCap ? <IconSnowCap size={ICON_SIZE.sm} /> : <IconIcicle size={ICON_SIZE.sm} />}
            {selectedEffectCount > 1 ? (
              <span>{title}</span>
            ) : (
              <InlineRename
                value={effect.name ?? ""}
                placeholder={spec.title}
                onCommit={onRenameEffect}
                ariaLabel="Effect name"
              />
            )}
          </div>
          <CopyPasteActions
            effectType={effect.type}
            hasClipboard={hasClipboard}
            onCopy={onCopy}
            onPaste={onPaste}
          />
        </div>
        {track.kind === "edges" ? (
          <SideScopeBar
            track={track}
            effect={effect}
            selectedSide={selectedSide}
            onSelectSide={onSelectSide}
            onToggleSideVisible={(visible) => onUpdate({ visible }, true)}
            onResetSide={onResetSide}
            onResetAllSides={onResetAllSides}
          />
        ) : null}
      </div>

      <div className={styles.inspectorBody}>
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
              side={selectedSide}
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
      </div>
    </div>
  );
}
