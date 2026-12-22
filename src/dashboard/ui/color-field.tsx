import styles from "./color-editor.module.css";
import { ColorPicker, type ColorPickerProps } from "./color-picker.js";
import { FieldRow } from "./field-row.js";
import { Popover } from "./popover.js";
import { SharedButton } from "./shared-button.js";

interface ColorFieldProps extends Pick<ColorPickerProps, "shades" | "onPick"> {
  label: string;
  pickerLabel?: string;
  color: string;
  mixed?: boolean;
  onReset?: () => void;
}

export function ColorField({
  label,
  pickerLabel = label,
  color,
  mixed,
  onReset,
  shades,
  onPick,
}: ColorFieldProps) {
  return (
    <FieldRow
      label={label}
      labelNote={
        <>
          {mixed && <small>Mixed</small>}
          {onReset && <SharedButton label={label.toLowerCase()} onClick={onReset} />}
        </>
      }
    >
      <Popover
        triggerIcon
        triggerClassName={styles.swatch}
        triggerTitle={mixed ? "Mixed" : color}
        triggerLabel={pickerLabel}
        trigger={<span className={styles.tileColor} style={{ background: color }} />}
      >
        {(close) => (
          <ColorPicker current={color} shades={shades} onPick={onPick} onPresetPicked={close} />
        )}
      </Popover>
    </FieldRow>
  );
}
