import { useState } from "react";
import { EMOJI_PREFIX, firstGrapheme } from "../../shared/index.js";
import { EMOJI_CATEGORIES } from "../state/emoji-catalog.js";
import { useNavigationField } from "../state/navigation.js";
import { Button } from "./button.js";
import { ICON_SIZE, IconLink, IconTrash, IconUpload } from "./icons.js";
import { popoverStyles } from "./popover.js";
import type { ShapePoolEditorProps } from "./shape-pool-editor.js";
import styles from "./shape-pool-editor.module.css";
import { ShapeIcon } from "./shape-pool-row.js";

type PickerTab = "icons" | "emoji";

function ShapeChoices({
  kind,
  options,
  selectedShapes,
  toggleShape,
  replacing,
}: Pick<ShapePoolEditorProps, "kind" | "options" | "selectedShapes"> & {
  toggleShape: (id: string) => void;
  replacing: boolean;
}) {
  return (
    <div className={styles.pickerGrid}>
      {options.map((opt) => {
        const active = selectedShapes.includes(opt.id);

        return (
          <Button
            key={opt.id}
            title={active && !replacing ? `${opt.label} (remove)` : opt.label}
            aria-label={opt.label}
            aria-pressed={active}
            className={styles.shapeBtn}
            variant={active ? "selected" : "neutral"}
            onClick={() => toggleShape(opt.id)}
          >
            <ShapeIcon shape={opt.id} kind={kind} size={ICON_SIZE.md} />
          </Button>
        );
      })}
    </div>
  );
}

function EmojiChoices({
  selectedShapes,
  toggleShape,
  replacing,
}: {
  selectedShapes: readonly string[];
  toggleShape: (id: string) => void;
  replacing: boolean;
}) {
  const [draft, setDraft] = useState("");
  const customGlyph = firstGrapheme(draft);

  function addCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!customGlyph) return;
    toggleShape(`${EMOJI_PREFIX}${customGlyph}`);
    setDraft("");
  }

  return (
    <>
      <div className={styles.emojiCatalog}>
        {EMOJI_CATEGORIES.map((category) => (
          <section key={category.id} className={styles.emojiSection}>
            <div className={styles.emojiCategory}>{category.label}</div>
            <div className={styles.emojiGrid}>
              {category.emojis.map((glyph) => {
                const id = `${EMOJI_PREFIX}${glyph}`;
                const active = selectedShapes.includes(id);

                return (
                  <Button
                    key={glyph}
                    title={active && !replacing ? `${glyph} (remove)` : glyph}
                    aria-label={`Emoji ${glyph}`}
                    aria-pressed={active}
                    className={styles.emojiBtn}
                    variant={active ? "selected" : "neutral"}
                    onClick={() => toggleShape(id)}
                  >
                    <span className={styles.emojiIcon}>{glyph}</span>
                  </Button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <form className={styles.emojiForm} onSubmit={addCustom}>
        <input
          type="text"
          className={styles.emojiInput}
          placeholder="Paste any emoji…"
          aria-label="Custom emoji"
          value={draft}
          onChange={(e) => setDraft(e.currentTarget.value)}
        />
        <Button type="submit" disabled={!customGlyph}>
          Add
        </Button>
      </form>
    </>
  );
}

type PickerProps = Parameters<typeof ShapeChoices>[0] & {
  canRemove: boolean;
  onRemove: () => void;
  onFile?: () => void;
  onUrl?: () => void;
};

export function PoolPicker({ canRemove, onRemove, onFile, onUrl, ...choices }: PickerProps) {
  const [tab, setTab] = useState<PickerTab>("icons");
  useNavigationField("library", tab, (saved) => {
    if (saved === "emoji") setTab(saved);
  });

  return (
    <>
      {choices.replacing && (
        <>
          <button
            type="button"
            className={`${popoverStyles.item} ${popoverStyles.itemDanger}`}
            onClick={onRemove}
            disabled={!canRemove}
          >
            <IconTrash size={ICON_SIZE.sm} />
            Remove
          </button>

          <div className={popoverStyles.divider} />
        </>
      )}

      <div className={styles.pickerTabs} role="tablist" aria-label="Shape library">
        <button
          type="button"
          role="tab"
          className={styles.pickerTab}
          aria-selected={tab === "icons"}
          onClick={() => setTab("icons")}
        >
          Icons
        </button>
        <button
          type="button"
          role="tab"
          className={styles.pickerTab}
          aria-selected={tab === "emoji"}
          onClick={() => setTab("emoji")}
        >
          Emoji
        </button>
      </div>

      {tab === "icons" ? (
        <ShapeChoices {...choices} />
      ) : (
        <EmojiChoices
          selectedShapes={choices.selectedShapes}
          toggleShape={choices.toggleShape}
          replacing={choices.replacing}
        />
      )}

      {(onFile || onUrl) && (
        <div className={styles.pickerActions}>
          {onFile && (
            <Button onClick={onFile}>
              <IconUpload size={ICON_SIZE.sm} />
              File
            </Button>
          )}
          {onUrl && (
            <Button onClick={onUrl}>
              <IconLink size={ICON_SIZE.sm} />
              URL
            </Button>
          )}
        </div>
      )}
    </>
  );
}
