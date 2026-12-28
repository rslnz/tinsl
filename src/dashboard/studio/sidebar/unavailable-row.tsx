import { useState } from "react";
import { Help } from "../../ui/help.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconTrash } from "../../ui/icons.js";
import type { UnavailableWidget } from "../persistence/widget-storage.js";
import { DeleteWidgetDialog } from "./delete-widget-dialog.js";
import css from "./widget-picker.module.css";

interface Props {
  entry: UnavailableWidget;
  remove: (entry: UnavailableWidget) => Promise<boolean | "changed">;
}

export function UnavailableRow({ entry, remove }: Props) {
  const [confirm, show] = useState(false);

  return (
    <div className={css.row} data-unavailable="">
      <div className={css.entry}>
        <strong>{entry.name}</strong>
      </div>
      <Help warning label={`Why ${entry.name} is unavailable`}>
        {entry.problem}
      </Help>
      <IconButton quiet danger title={`Delete ${entry.name}`} onClick={() => show(true)}>
        <IconTrash size={15} />
      </IconButton>
      {confirm && (
        <DeleteWidgetDialog
          name={entry.name}
          remove={() => remove(entry)}
          close={() => show(false)}
        />
      )}
    </div>
  );
}
