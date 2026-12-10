import type { ColorOrderMode } from "../../shared/index.js";
import { ICON_SIZE, IconShuffle } from "./icons.js";
import { Segmented, type SegmentedOption } from "./segmented.js";

export interface OrderToggleProps {
  value: ColorOrderMode;
  label: string;
  onChange: (mode: ColorOrderMode) => void;
}

const ORDER_OPTIONS: readonly SegmentedOption<ColorOrderMode>[] = [
  { value: "seq", label: "Seq", title: "In sequence" },
  {
    value: "random",
    label: "Mix",
    title: "Random order",
    icon: <IconShuffle size={ICON_SIZE.xs} />,
  },
];

export function OrderToggle({ value, label, onChange }: OrderToggleProps) {
  return <Segmented label={label} value={value} options={ORDER_OPTIONS} onChange={onChange} />;
}
