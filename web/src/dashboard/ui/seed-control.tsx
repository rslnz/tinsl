import { FieldRow } from "./field-row.js";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconDice } from "./icons.js";
import { ScrubBar } from "./scrub-bar.js";

export interface SeedControlProps {
  value: number;
  overridden?: boolean;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
  onResetOverride?: () => void;
}

export function SeedControl({
  value,
  overridden = false,
  onChange,
  onCommit,
  onResetOverride,
}: SeedControlProps) {
  return (
    <>
      <FieldRow label="Randomize Pattern">
        <IconButton
          title="Randomize seed"
          onClick={() => onCommit(Math.floor(Math.random() * 9999))}
        >
          <IconDice size={ICON_SIZE.sm} />
        </IconButton>
      </FieldRow>
      <ScrubBar
        label="Seed"
        value={value}
        min={0}
        max={9999}
        defaultValue={0}
        overridden={overridden}
        onChange={onChange}
        onCommit={onCommit}
        onResetOverride={onResetOverride}
      />
    </>
  );
}
