import { decorationName, type Placement, type Project } from "../../shared/scene/scene.js";
import type { PlacementEditor } from "./shape-editor.js";

function selectName(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}

export function InlineNameInput({
  initial,
  label,
  className,
  validate,
  onCommit,
  onDone,
}: {
  initial: string;
  label: string;
  className?: string;
  validate?: (value: string) => string;
  onCommit: (value: string) => void;
  onDone: () => void;
}) {
  return (
    <input
      ref={selectName}
      className={className}
      aria-label={label}
      defaultValue={initial}
      maxLength={48}
      onInput={(e) => e.currentTarget.setCustomValidity("")}
      onBlur={(e) => {
        const value = e.currentTarget.value.trim();
        if (!validate?.(value)) onCommit(value);
        onDone();
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;

        const input = e.currentTarget;
        if (e.key === "Escape") {
          e.preventDefault();
          input.value = initial;
          input.blur();
          return;
        }

        if (e.key !== "Enter") return;

        e.preventDefault();
        const error = validate?.(input.value.trim());
        if (error) {
          input.setCustomValidity(error);
          input.reportValidity();
          return;
        }

        input.blur();
      }}
    />
  );
}

export function DecorationNameInput({
  item,
  studio,
  className,
  close,
}: {
  item: Placement;
  studio: Pick<PlacementEditor, "patch"> & { project: Project };
  className?: string;
  close: () => void;
}) {
  const initial = decorationName(item, studio.project);

  return (
    <InlineNameInput
      initial={initial}
      label="Decoration name"
      className={className}
      onCommit={(trimmed) => {
        const name = trimmed || undefined;
        if (name !== initial && name !== item.name) studio.patch(item, { name });
      }}
      onDone={close}
    />
  );
}
