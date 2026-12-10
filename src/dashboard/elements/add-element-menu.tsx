import buttonStyles from "../ui/button.module.css";
import { ICON_SIZE, IconCloudSnow, IconLine, IconPlus } from "../ui/icons.js";
import { Popover, popoverStyles } from "../ui/popover.js";

export type ElementKind = "line" | "atmosphere";

const ELEMENTS = [
  { kind: "line", label: "Line", Icon: IconLine },
  { kind: "atmosphere", label: "Atmosphere", Icon: IconCloudSnow },
] as const;

interface AddElementMenuProps {
  compact?: boolean;
  onAdd: (kind: ElementKind) => void;
}

export function AddElementMenu({ compact = false, onAdd }: AddElementMenuProps) {
  return (
    <Popover
      trigger={compact ? <IconPlus size={ICON_SIZE.xs} /> : "Add element"}
      triggerClassName={compact ? buttonStyles.compact : undefined}
      triggerIcon={compact}
      triggerQuiet={compact}
      triggerLabel="Add element"
    >
      {(close) =>
        ELEMENTS.map(({ kind, label, Icon }) => (
          <button
            key={kind}
            type="button"
            className={popoverStyles.item}
            onClick={() => {
              onAdd(kind);
              close();
            }}
          >
            <span>{label}</span>
            <Icon size={ICON_SIZE.sm} />
          </button>
        ))
      }
    </Popover>
  );
}
