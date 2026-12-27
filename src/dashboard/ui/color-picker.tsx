import { useCallback, useContext, useEffect, useEffectEvent, useRef, useState } from "react";
import styles from "./color-editor.module.css";
import { ColorPlane, fromHex, type Hsv, toHex } from "./color-plane.js";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconTrash } from "./icons.js";
import { EditContext } from "./use-edit-drag.js";

const DEFAULT_SHADES = [
  ["Red", "#ff3333"],
  ["Orange", "#ff8000"],
  ["Gold", "#ffbf00"],
  ["Green", "#22c55e"],
  ["Turquoise", "#22cbbf"],
  ["Blue", "#287eff"],
  ["Violet", "#9955ed"],
  ["Pink", "#ed5298"],
] as const;

export interface ColorPickerProps {
  current?: string;
  shades?: readonly (readonly [name: string, color: string])[];
  onPick: (color: string, record?: boolean) => void;
  onPresetPicked: () => void;
  onRemove?: () => void;
  canRemove?: boolean;
}

function parseHex(raw: string): string | null {
  const digits = raw.trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(digits) ? `#${digits.toLowerCase()}` : null;
}

function useColorPickerState(
  current: string | undefined,
  onPick: (color: string, record?: boolean) => void,
  onPresetPicked: () => void,
) {
  const history = useContext(EditContext);
  const [draft, setDraft] = useState(current ?? "#ffd28c");
  const [hsv, setHsv] = useState(() => fromHex(current ?? "#ffd28c"));

  const state = useRef({
    lastPicked: current,
    committed: current?.toLowerCase(),
    pendingHex: null as string | null,
    dirtyHex: false,
    hexInvalid: false,
    skipCommit: false,
  });

  const resetDisplay = useCallback(
    (
      hex: string,
      patch: Partial<Pick<typeof state.current, "lastPicked" | "committed">>,
      exact?: Hsv,
    ) => {
      Object.assign(state.current, {
        pendingHex: null,
        dirtyHex: false,
        hexInvalid: false,
        ...patch,
      });

      setDraft(hex);
      setHsv((prev) => exact ?? fromHex(hex, prev.h));
    },
    [],
  );

  useEffect(() => {
    if (!current || current.toLowerCase() === state.current.lastPicked?.toLowerCase()) return;
    resetDisplay(current, { lastPicked: current, committed: current.toLowerCase() });
  }, [current, resetDisplay]);

  const flushUnmount = useEffectEvent(() => {
    const s = state.current;
    if (s.skipCommit || !s.pendingHex) return;

    if (s.hexInvalid) {
      history?.discardPreview();
      return;
    }

    if (s.pendingHex !== s.committed) onPick(s.pendingHex, true);
  });

  useEffect(() => flushUnmount, []);

  function resetMix(next: Hsv) {
    resetDisplay(toHex(next), { lastPicked: state.current.committed }, next);
  }

  function mix(next: Hsv, record: boolean) {
    const hex = toHex(next);
    const s = state.current;

    if (record && hex === s.committed) {
      history?.discardPreview();
      return resetMix(next);
    }

    resetDisplay(hex, { lastPicked: hex, committed: record ? hex : s.committed }, next);
    onPick(hex, record);
  }

  function revertHex() {
    const s = state.current;
    const restore = s.committed ?? toHex(hsv);
    const hadPreview = s.pendingHex !== null;

    resetDisplay(restore, { lastPicked: s.committed });
    if (hadPreview) history?.discardPreview();
  }

  function commitHex() {
    const s = state.current;
    if (!s.dirtyHex && s.pendingHex === null) return;

    const hex = parseHex(draft);
    if (!hex) return revertHex();

    const changed = hex !== s.committed;
    resetDisplay(hex, { lastPicked: hex, committed: changed ? hex : s.committed });
    if (changed) onPick(hex, true);
    else history?.discardPreview();
  }

  function pickShade(color: string) {
    resetDisplay(color, { lastPicked: color, committed: color.toLowerCase() });
    onPick(color);
    onPresetPicked();
  }

  function editHex(raw: string) {
    const s = state.current;
    s.dirtyHex = true;
    setDraft(raw);

    const hex = parseHex(raw);
    s.hexInvalid = !hex;
    if (!hex) return;

    s.lastPicked = hex;
    s.pendingHex = hex;
    setHsv((prev) => fromHex(hex, prev.h));

    if (s.committed !== undefined && hex !== current?.toLowerCase()) onPick(hex, false);
  }

  return {
    draft,
    hsv,
    mix,
    resetMix,
    revertHex,
    commitHex,
    pickShade,
    editHex,
    skipCommit: () => {
      state.current.skipCommit = true;
      state.current.pendingHex = null;
    },
  };
}

export function ColorPicker({
  current,
  shades = DEFAULT_SHADES,
  onPick,
  onPresetPicked,
  onRemove,
  canRemove,
}: ColorPickerProps) {
  const picker = useColorPickerState(current, onPick, onPresetPicked);

  return (
    <div className={styles.colorPopup}>
      <div className={styles.shadeGrid}>
        {shades.map(([name, color]) => (
          <button
            type="button"
            key={color}
            className={styles.swatch}
            title={name}
            aria-label={name}
            aria-pressed={color === current?.toLowerCase()}
            style={{ background: color }}
            onClick={() => picker.pickShade(color)}
          />
        ))}
      </div>

      <ColorPlane color={picker.hsv} change={picker.mix} reset={picker.resetMix} />

      <div className={styles.editBar}>
        <span className={styles.currentColor} style={{ backgroundColor: toHex(picker.hsv) }} />
        <input
          type="text"
          aria-label="Hex color"
          autoComplete="off"
          spellCheck={false}
          className={styles.hexInput}
          value={picker.draft}
          onChange={(e) => picker.editHex(e.target.value)}
          onBlur={picker.commitHex}
          aria-invalid={!!picker.draft && !parseHex(picker.draft)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.stopPropagation();
              e.preventDefault();
              picker.revertHex();
            } else if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
        />
        {onRemove && (
          <IconButton
            quiet
            title="Remove color"
            disabled={!canRemove}
            onClick={() => {
              picker.skipCommit();
              onRemove();
            }}
          >
            <IconTrash size={ICON_SIZE.sm} />
          </IconButton>
        )}
      </div>
    </div>
  );
}
