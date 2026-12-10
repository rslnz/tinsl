import type { EditorAppState, WidgetKind } from "@tinsl/shared";
import { type Dispatch, useState } from "react";
import type { EditorAction } from "./state/editor-store.js";
import { newWidgetId } from "./state/presets.js";

export interface WidgetCommands {
  select: (id: string) => void;
  add: (kind: WidgetKind) => void;
  duplicate: () => void;
  rename: () => void;
  remove: () => void;
}

export type WidgetDialogAction = { type: "rename" | "delete"; id: string };

export function useWidgetCommands(
  app: EditorAppState,
  dispatch: Dispatch<EditorAction>,
  clearVertex: () => void,
) {
  const [dialog, setDialog] = useState<WidgetDialogAction>();
  const [lastDeletedId, setLastDeletedId] = useState<string>();
  const target = dialog && app.widgets.find(({ id }) => id === dialog.id);

  const commands: WidgetCommands = {
    select(id) {
      clearVertex();
      dispatch({ type: "selectWidget", id });
    },
    add(kind) {
      clearVertex();
      dispatch({ type: "addWidget", kind, id: newWidgetId() });
    },
    duplicate() {
      clearVertex();
      dispatch({ type: "duplicateWidget", sourceId: app.activeWidgetId, id: newWidgetId() });
    },
    rename: () => setDialog({ type: "rename", id: app.activeWidgetId }),
    remove: () => setDialog({ type: "delete", id: app.activeWidgetId }),
  };

  return {
    lastDeletedId,
    commands,
    dialog: target && dialog ? { type: dialog.type, widget: target } : undefined,
    close: () => setDialog(undefined),
    confirm(name: string) {
      if (!target || !dialog) return;

      if (dialog.type === "rename") {
        dispatch({ type: "renameWidget", id: target.id, name });
      } else {
        clearVertex();

        setLastDeletedId(target.id);
        dispatch({ type: "deleteWidget", id: target.id });
      }

      setDialog(undefined);
    },
  };
}
