import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { DecorEffect, DecorTrack, EffectParams, EffectType } from "../../shared/index.js";
import type { PasteScope } from "../state/editor-store.js";
import { isVerticalPath } from "../state/layer-ops.js";
import buttonStyles from "../ui/button.module.css";
import { IconButton } from "../ui/icon-button.js";
import {
  ICON_SIZE,
  IconArrowDown,
  IconArrowUp,
  IconBulb,
  IconCopy,
  IconDuplicate,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconIcicle,
  IconMore,
  IconPaste,
  IconPlus,
  IconSnowCap,
  IconTinsel,
  IconTransform,
  IconTrash,
} from "../ui/icons.js";
import { InlineRename } from "../ui/inline-rename.js";
import { Popover, popoverStyles } from "../ui/popover.js";
import stackStyles from "./effects-stack.module.css";
import { GarlandControls } from "./garland-inspector.js";
import { WinterControls } from "./winter-inspector.js";

export type EffectKindKey = "lights" | "tinsel" | "cap" | "icicles";

export const GEOMETRY_TAB = "__geometry__";

export interface EffectsStackProps {
  tracks: readonly DecorTrack[];
  clipboards: Partial<Record<EffectType, EffectParams>>;
  assetPreviews: Record<string, string>;
  onAddEffect: (kind: EffectKindKey) => void;
  onUpdateEffects: (
    effectIds: readonly string[],
    patch: Partial<EffectParams>,
    record?: boolean,
  ) => void;
  onRenameEffect: (trackId: string, effectId: string, name: string) => void;
  onToggleEffectsVisible: (effectIds: readonly string[]) => void;
  onMoveEffectOrder: (trackId: string, effectId: string, direction: "up" | "down") => void;
  onDuplicateEffect: (trackId: string, effectId: string) => void;
  onDeleteEffects: (effectIds: readonly string[]) => void;
  onCopyEffect: (effect: DecorEffect) => void;
  onPasteEffect: (effectIds: readonly string[], scope: PasteScope) => void;
  onUploadEffectFiles: (effectIds: readonly string[], files: FileList) => void;
}

export interface EffectSlot {
  key: string;
  kind: EffectKindKey;
  slotIndex: number;
  representative: DecorEffect;
  trackId: string;
  effectIds: string[];
  lineCount: number;
  allHidden: boolean;
}

const EFFECT_BUTTONS: ReadonlyArray<readonly [EffectKindKey, string, ReactNode]> = [
  ["lights", "Lights", <IconBulb key="b" size={ICON_SIZE.sm} />],
  ["tinsel", "Tinsel", <IconTinsel key="t" size={ICON_SIZE.sm} />],
  ["cap", "Snow Cap", <IconSnowCap key="c" size={ICON_SIZE.sm} />],
  ["icicles", "Icicles", <IconIcicle key="i" size={ICON_SIZE.sm} />],
];

const KIND_LABELS: Record<EffectKindKey, string> = {
  lights: "Lights",
  tinsel: "Tinsel",
  cap: "Snow Cap",
  icicles: "Icicles",
};

function resolveEffectKind(eff: DecorEffect): EffectKindKey {
  if (eff.type === "cap") return "cap";
  if (eff.type === "icicles") return "icicles";
  if (eff.type === "tinsel" || eff.kind === "tinsel") return "tinsel";
  return "lights";
}

function renderKindIcon(kind: EffectKindKey) {
  if (kind === "cap") return <IconSnowCap size={ICON_SIZE.sm} />;
  if (kind === "icicles") return <IconIcicle size={ICON_SIZE.sm} />;
  if (kind === "tinsel") return <IconTinsel size={ICON_SIZE.sm} />;
  return <IconBulb size={ICON_SIZE.sm} />;
}

function appendPoolTokens(
  shapes: readonly string[],
  assets: readonly string[],
  existingOrder: readonly string[] | undefined,
  newTokens: readonly string[],
): string[] {
  const base = existingOrder
    ? [...existingOrder]
    : [...shapes.map((s) => `s:${s}`), ...assets.map((a) => `a:${a}`)];
  return [...base, ...newTokens];
}

export function buildEffectSlots(tracks: readonly DecorTrack[]): EffectSlot[] {
  if (tracks.length === 0) return [];

  if (tracks.length === 1 && tracks[0]) {
    const track = tracks[0];
    const kindCounts: Record<EffectKindKey, number> = { lights: 0, tinsel: 0, cap: 0, icicles: 0 };
    // Natural draw order so newly added effects appear on the right next to "+ Effect"
    return track.effects.map((eff) => {
      const kind = resolveEffectKind(eff);
      const idx = kindCounts[kind];
      kindCounts[kind] = idx + 1;
      return {
        key: eff.id,
        kind,
        slotIndex: idx,
        representative: eff,
        trackId: track.id,
        effectIds: [eff.id],
        lineCount: 1,
        allHidden: eff.visible === false,
      };
    });
  }

  const slotMap = new Map<string, EffectSlot>();
  for (const track of tracks) {
    const kindCounts: Record<EffectKindKey, number> = { lights: 0, tinsel: 0, cap: 0, icicles: 0 };
    for (const eff of track.effects) {
      const kind = resolveEffectKind(eff);
      const idx = kindCounts[kind];
      kindCounts[kind] = idx + 1;
      const key = `${kind}:${idx}`;
      const existing = slotMap.get(key);
      if (existing) {
        existing.effectIds.push(eff.id);
        existing.lineCount += 1;
        existing.allHidden = existing.allHidden && eff.visible === false;
      } else {
        slotMap.set(key, {
          key,
          kind,
          slotIndex: idx,
          representative: eff,
          trackId: track.id,
          effectIds: [eff.id],
          lineCount: 1,
          allHidden: eff.visible === false,
        });
      }
    }
  }

  return Array.from(slotMap.values());
}

function getSlotLabel(slot: EffectSlot, singleLine: boolean): string {
  const base = KIND_LABELS[slot.kind];
  if (singleLine && slot.representative.name) return slot.representative.name;
  return slot.slotIndex > 0 ? `${base} ${slot.slotIndex + 1}` : base;
}

export function useInspectorTabs(tracks: readonly DecorTrack[]) {
  const slots = useMemo(() => buildEffectSlots(tracks), [tracks]);
  const selectionKey = tracks.map((t) => t.id).join(",");
  const prevSelectionRef = useRef(selectionKey);
  const prevSlotKeysRef = useRef<Set<string>>(new Set(slots.map((s) => s.key)));
  const [activeTab, setActiveTab] = useState<string>(() => slots[0]?.key ?? GEOMETRY_TAB);

  useEffect(() => {
    const keys = slots.map((s) => s.key);
    if (prevSelectionRef.current !== selectionKey) {
      prevSelectionRef.current = selectionKey;
      prevSlotKeysRef.current = new Set(keys);
      setActiveTab(keys[0] ?? GEOMETRY_TAB);
      return;
    }

    const prev = prevSlotKeysRef.current;
    const added = keys.find((k) => !prev.has(k));
    prevSlotKeysRef.current = new Set(keys);
    if (added) {
      setActiveTab(added);
      return;
    }

    if (activeTab !== GEOMETRY_TAB && !keys.includes(activeTab)) {
      setActiveTab(keys[0] ?? GEOMETRY_TAB);
    }
  }, [activeTab, selectionKey, slots]);

  const activeSlotIndex = slots.findIndex((s) => s.key === activeTab);
  const activeSlot = activeSlotIndex >= 0 ? (slots[activeSlotIndex] ?? null) : null;

  return { slots, activeTab, setActiveTab, activeSlot, activeSlotIndex };
}

export function InspectorTabBar({
  tracks,
  slots,
  activeTab,
  onSelectTab,
  onAddEffect,
}: {
  tracks: readonly DecorTrack[];
  slots: readonly EffectSlot[];
  activeTab: string;
  onSelectTab: (key: string) => void;
  onAddEffect: (kind: EffectKindKey) => void;
}) {
  const totalLines = tracks.length;
  const singleLine = totalLines === 1;
  const allVertical = tracks.length > 0 && tracks.every(isVerticalPath);

  return (
    <div className={stackStyles.tabBar}>
      <div className={stackStyles.tabScroll} role="tablist" aria-label="Inspector sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === GEOMETRY_TAB}
          className={`${stackStyles.tab} ${activeTab === GEOMETRY_TAB ? stackStyles.tabActive : ""}`}
          onClick={() => onSelectTab(GEOMETRY_TAB)}
        >
          <IconTransform size={ICON_SIZE.sm} />
          <span>Transform</span>
        </button>

        {slots.map((slot) => {
          const active = activeTab === slot.key;
          const label = getSlotLabel(slot, singleLine);
          const count =
            !singleLine && slot.lineCount !== totalLines
              ? `${slot.lineCount}/${totalLines}`
              : !singleLine
                ? String(slot.lineCount)
                : null;
          return (
            <button
              key={slot.key}
              type="button"
              role="tab"
              aria-selected={active}
              className={`${stackStyles.tab} ${active ? stackStyles.tabActive : ""} ${slot.allHidden ? stackStyles.tabHidden : ""}`}
              onClick={() => onSelectTab(slot.key)}
            >
              {renderKindIcon(slot.kind)}
              <span>{label}</span>
              {count ? <span className={stackStyles.tabBadge}>{count}</span> : null}
            </button>
          );
        })}
      </div>

      <Popover
        triggerClassName={`${stackStyles.addTabBtn} ${buttonStyles.compact}`}
        triggerLabel="Add effect"
        triggerQuiet
        trigger={
          <>
            <IconPlus size={ICON_SIZE.xs} />
            <span>Effect</span>
          </>
        }
      >
        {(close) => (
          <>
            <div className={popoverStyles.sectionLabel}>Add effect</div>
            {EFFECT_BUTTONS.map(([kind, label, icon]) => {
              const verticalOnlyDisabled = allVertical && (kind === "cap" || kind === "icicles");
              return (
                <button
                  key={kind}
                  type="button"
                  disabled={verticalOnlyDisabled}
                  title={verticalOnlyDisabled ? "Not available on vertical lines" : undefined}
                  className={popoverStyles.item}
                  onClick={() => {
                    onAddEffect(kind);
                    close();
                  }}
                >
                  <span>{label}</span>
                  {icon}
                </button>
              );
            })}
          </>
        )}
      </Popover>
    </div>
  );
}

function SlotMenu({
  slot,
  singleLine,
  canMoveUp,
  canMoveDown,
  hasClipboard,
  onStartRename,
  onMoveOrder,
  onCopy,
  onPaste,
  onDuplicate,
  onDelete,
  close,
}: {
  slot: EffectSlot;
  singleLine: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  hasClipboard: boolean;
  onStartRename: () => void;
  onMoveOrder: (direction: "up" | "down") => void;
  onCopy: () => void;
  onPaste: (scope: PasteScope) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  close: () => void;
}) {
  return (
    <>
      {singleLine ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            close();
            onStartRename();
          }}
        >
          <span>Rename</span>
          <IconEdit size={ICON_SIZE.sm} />
        </button>
      ) : null}
      {singleLine && canMoveUp ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onMoveOrder("up");
            close();
          }}
        >
          <span>Bring forward</span>
          <IconArrowUp size={ICON_SIZE.sm} />
        </button>
      ) : null}
      {singleLine && canMoveDown ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onMoveOrder("down");
            close();
          }}
        >
          <span>Send backward</span>
          <IconArrowDown size={ICON_SIZE.sm} />
        </button>
      ) : null}
      <button
        type="button"
        className={popoverStyles.item}
        onClick={() => {
          onCopy();
          close();
        }}
      >
        <span>Copy settings</span>
        <IconCopy size={ICON_SIZE.sm} />
      </button>
      {hasClipboard ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onPaste("all");
            close();
          }}
        >
          <span>Paste settings</span>
          <IconPaste size={ICON_SIZE.sm} />
        </button>
      ) : null}
      {singleLine ? (
        <button
          type="button"
          className={popoverStyles.item}
          onClick={() => {
            onDuplicate();
            close();
          }}
        >
          <span>Duplicate</span>
          <IconDuplicate size={ICON_SIZE.sm} />
        </button>
      ) : null}
      <div className={popoverStyles.divider} />
      <button
        type="button"
        className={`${popoverStyles.item} ${popoverStyles.itemDanger}`}
        onClick={() => {
          onDelete();
          close();
        }}
      >
        <span>{singleLine ? "Delete" : `Delete (${slot.effectIds.length})`}</span>
        <IconTrash size={ICON_SIZE.sm} />
      </button>
    </>
  );
}

export function ActiveEffectPanel({
  slot,
  slotIndex,
  slotCount,
  totalLines,
  clipboards,
  assetPreviews,
  onUpdateEffects,
  onRenameEffect,
  onToggleEffectsVisible,
  onMoveEffectOrder,
  onDuplicateEffect,
  onDeleteEffects,
  onCopyEffect,
  onPasteEffect,
  onUploadEffectFiles,
}: Omit<EffectsStackProps, "tracks" | "onAddEffect"> & {
  slot: EffectSlot;
  slotIndex: number;
  slotCount: number;
  totalLines: number;
}) {
  const [renaming, setRenaming] = useState(false);
  const singleLine = totalLines === 1;
  const eff = slot.representative;
  const baseLabel = KIND_LABELS[slot.kind];
  const multiLabel = slot.slotIndex > 0 ? `${baseLabel} #${slot.slotIndex + 1}` : baseLabel;
  const countBadge =
    slot.lineCount === totalLines
      ? `${slot.lineCount} lines`
      : `${slot.lineCount}/${totalLines} lines`;
  const isWinter = eff.type === "cap" || eff.type === "icicles";
  const effShapes = eff.bulbShapes ?? (eff.assets?.length ? [] : ["classic"]);
  const onUpdate = (patch: Partial<EffectParams>, record?: boolean) =>
    onUpdateEffects(slot.effectIds, patch, record);

  return (
    <div className={stackStyles.effectPanel}>
      <div className={stackStyles.effectToolbar}>
        <div
          className={`${stackStyles.effectToolbarTitle} ${slot.allHidden ? stackStyles.effectToolbarHidden : ""}`}
        >
          {renderKindIcon(slot.kind)}
          {singleLine ? (
            <InlineRename
              value={eff.name ?? ""}
              placeholder={baseLabel}
              editing={renaming}
              onEditingChange={setRenaming}
              onCommit={(name) => onRenameEffect(slot.trackId, eff.id, name)}
              ariaLabel="Effect name"
            />
          ) : (
            <>
              <span>{multiLabel}</span>
              <span className={stackStyles.slotBadge}>{countBadge}</span>
            </>
          )}
        </div>

        <div className={stackStyles.slotActions}>
          <IconButton
            quiet
            title={slot.allHidden ? "Show effect" : "Hide effect"}
            onClick={() => onToggleEffectsVisible(slot.effectIds)}
          >
            {slot.allHidden ? <IconEyeOff size={ICON_SIZE.sm} /> : <IconEye size={ICON_SIZE.sm} />}
          </IconButton>
          <Popover
            triggerIcon
            triggerQuiet
            triggerLabel="Effect options"
            trigger={<IconMore size={ICON_SIZE.sm} />}
          >
            {(close) => (
              <SlotMenu
                slot={slot}
                singleLine={singleLine}
                canMoveUp={slotIndex < slotCount - 1}
                canMoveDown={slotIndex > 0}
                hasClipboard={Boolean(clipboards[eff.type])}
                onStartRename={() => setRenaming(true)}
                onMoveOrder={(dir) => onMoveEffectOrder(slot.trackId, eff.id, dir)}
                onCopy={() => onCopyEffect(eff)}
                onPaste={(scope) => onPasteEffect(slot.effectIds, scope)}
                onDuplicate={() => onDuplicateEffect(slot.trackId, eff.id)}
                onDelete={() => onDeleteEffects(slot.effectIds)}
                close={close}
              />
            )}
          </Popover>
        </div>
      </div>

      {isWinter ? (
        <WinterControls
          effect={eff}
          side={null}
          onUpdate={onUpdate}
          onResetSideKey={() => undefined}
        />
      ) : (
        <GarlandControls
          effect={eff}
          side={null}
          assetPreviews={assetPreviews}
          onUpdate={onUpdate}
          onResetSideKey={() => undefined}
          onUploadFiles={(files) => onUploadEffectFiles(slot.effectIds, files)}
          onAddUrl={(url) =>
            onUpdate(
              {
                assets: [...(eff.assets ?? []), url],
                poolOrder: appendPoolTokens(effShapes, eff.assets ?? [], eff.poolOrder, [
                  `a:${url}`,
                ]),
              },
              true,
            )
          }
          onRemoveAsset={(id) =>
            onUpdate(
              {
                assets: (eff.assets ?? []).filter((a) => a !== id),
                poolOrder: (eff.poolOrder ?? []).filter((t) => t !== `a:${id}`),
              },
              true,
            )
          }
        />
      )}
    </div>
  );
}
