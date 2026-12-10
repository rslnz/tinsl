import { useEffect, useRef, useState } from "react";
import type { EditorWidget } from "../shared/index.js";
import { MAX_WIDGET_NAME_LENGTH, widgetNameTaken } from "./state/editor-widgets.js";
import { Button } from "./ui/button.js";
import styles from "./ui/form.module.css";
import { ICON_SIZE, IconTrash } from "./ui/icons.js";
import { Modal } from "./ui/modal.js";
import type { WidgetDialogAction } from "./use-widget-commands.js";

interface WidgetDialogProps {
  type: WidgetDialogAction["type"];
  widget: EditorWidget;
  widgets: readonly EditorWidget[];
  onConfirm: (name: string) => void;
  onClose: () => void;
}

export function WidgetDialog({ type, widget, widgets, onConfirm, onClose }: WidgetDialogProps) {
  const [name, setName] = useState(widget.name);
  const rename = type === "rename";
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const duplicate = rename && widgetNameTaken(widgets, name, widget.id);
  const valid = rename ? Boolean(name.trim()) && !duplicate : widgets.length > 1;

  useEffect(() => {
    if (rename) {
      input.current?.focus();
      input.current?.select();
    } else {
      cancel.current?.focus();
    }
  }, [rename]);

  return (
    <Modal title={rename ? "Rename widget" : "Delete widget"} onClose={onClose}>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) onConfirm(name);
        }}
      >
        {rename ? (
          <label className={styles.label}>
            Widget name
            <input
              ref={input}
              className={styles.field}
              name="name"
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={MAX_WIDGET_NAME_LENGTH}
              aria-invalid={duplicate}
              aria-describedby={duplicate ? "widget-name-error" : undefined}
            />
          </label>
        ) : (
          <p>
            Delete <strong>{widget.name}</strong> from the editor? Its OBS sources will stay in
            their scenes and stop receiving updates.
          </p>
        )}
        {duplicate && (
          <p id="widget-name-error" className={styles.error} role="alert">
            This widget name is already in use.
          </p>
        )}
        <div className={`${styles.actions} ${styles.endActions}`}>
          <Button ref={cancel} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={rename ? "primary" : "danger"} type="submit" disabled={!valid}>
            {!rename && <IconTrash size={ICON_SIZE.sm} />}
            {rename ? "Save name" : "Delete widget"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
