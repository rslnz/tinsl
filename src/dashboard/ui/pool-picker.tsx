import { BulbShapeIcon } from "./bulb-shape-icon.js";
import { Button } from "./button.js";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import { ICON_SIZE, IconLink, IconTrash, IconUpload } from "./icons.js";
import { popoverStyles } from "./popover.js";
import type { ShapePoolEditorProps } from "./shape-pool-editor.js";
import styles from "./shape-pool-editor.module.css";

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
            {kind === "bulb" ? (
              <BulbShapeIcon shape={opt.id} size={ICON_SIZE.md} />
            ) : (
              <FlakeShapeIcon shape={opt.id} size={ICON_SIZE.md} />
            )}
          </Button>
        );
      })}
    </div>
  );
}

type PickerProps = Parameters<typeof ShapeChoices>[0] & {
  canRemove: boolean;
  onRemove: () => void;
  onFile?: () => void;
  onUrl?: () => void;
};

export function PoolPicker({ canRemove, onRemove, onFile, onUrl, ...choices }: PickerProps) {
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

      <ShapeChoices {...choices} />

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
