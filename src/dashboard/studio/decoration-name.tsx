import { decorationName, type Placement } from "../../shared/scene/scene.js";
import type { Studio } from "./use-studio.js";

function selectName(input: HTMLInputElement | null) {
  input?.focus();
  input?.select();
}

export function DecorationNameInput({
  item,
  studio,
  className,
  close,
}: {
  item: Placement;
  studio: Studio;
  className?: string;
  close: () => void;
}) {
  const initial = decorationName(item, studio.project);

  return (
    <input
      ref={selectName}
      className={className}
      aria-label="Decoration name"
      defaultValue={initial}
      maxLength={48}
      onBlur={(e) => {
        const name = e.currentTarget.value.trim() || undefined;
        if (name !== initial && name !== item.name) studio.patch(item, { name });
        close();
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || (e.key !== "Escape" && e.key !== "Enter")) return;
        e.preventDefault();
        if (e.key === "Escape") e.currentTarget.value = initial;
        e.currentTarget.blur();
      }}
    />
  );
}
