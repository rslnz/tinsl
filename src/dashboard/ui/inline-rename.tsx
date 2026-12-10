import { useEffect, useRef, useState } from "react";
import { ICON_SIZE, IconEdit } from "./icons.js";
import styles from "./inline-rename.module.css";

export interface InlineRenameProps {
  value: string;
  placeholder: string;
  onCommit: (next: string) => void;
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  trigger?: "click" | "none";
  ariaLabel?: string;
}

export function InlineRename({
  value,
  placeholder,
  onCommit,
  editing: controlledEditing,
  onEditingChange,
  trigger = "click",
  ariaLabel = "Rename",
}: InlineRenameProps) {
  const [internalEditing, setInternalEditing] = useState(false);
  const editing = controlledEditing ?? internalEditing;
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const setEditing = (next: boolean) => {
    setInternalEditing(next);
    onEditingChange?.(next);
  };

  useEffect(() => {
    if (!editing) return;
    setDraft(value);
    const el = inputRef.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, [editing, value]);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed !== value.trim()) {
      onCommit(trimmed);
    }

    setEditing(false);
  };

  const cancel = () => {
    setDraft(value);
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        className={styles.input}
        aria-label={ariaLabel}
        name="name"
        autoComplete="off"
        placeholder={placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
      />
    );
  }

  const shown = value.trim() || placeholder;
  if (trigger === "none") {
    return <span className={styles.text}>{shown}</span>;
  }

  return (
    <button
      type="button"
      className={styles.displayBtn}
      title="Click to rename"
      onClick={(e) => {
        e.stopPropagation();
        setEditing(true);
      }}
    >
      <span className={styles.text}>{shown}</span>
      <IconEdit size={ICON_SIZE.xs} className={styles.editIcon} />
    </button>
  );
}
