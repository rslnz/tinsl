import type { ColorOrderMode } from "../../shared/index.js";
import colorStyles from "./color-editor.module.css";
import { IconButton } from "./icon-button.js";
import { IconShuffle } from "./icons.js";

interface OrderToggleProps {
  value: ColorOrderMode;
  title: string;
  onChange: (mode: ColorOrderMode) => void;
}

export function OrderToggle({ value, title, onChange }: OrderToggleProps) {
  const active = value === "random";

  return (
    <IconButton
      title={title}
      active={active}
      quiet={!active}
      onClick={() => onChange(active ? "seq" : "random")}
    >
      <IconShuffle size={14} />
    </IconButton>
  );
}

export function SequenceArrow() {
  return (
    <span className={colorStyles.seqArrow} aria-hidden="true">
      ›
    </span>
  );
}
