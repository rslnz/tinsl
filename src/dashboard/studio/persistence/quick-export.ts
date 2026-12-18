import type { Session } from "../session.js";
import { downloadBackup } from "./backup.js";
import { obsDocument, subset } from "./project-transfer.js";
import { empty } from "./storage.js";
import { type LocalWidget, serializeWidget } from "./widget-storage.js";

export function exportScene(session: Session, index: number) {
  const scenes = session.obsScenes;
  const { project } = obsDocument(session);
  const data = subset({ scenes, project }, new Set([index]), new Set());
  if (!data.project.items.length) return session.notify("No decorations to export.");
  void downloadBackup(data).catch(() => session.notify("Couldn’t export scene."));
}

export function exportWidget(session: Session, widget: LocalWidget) {
  const saved = serializeWidget(widget);
  if (!saved) return;
  void downloadBackup({ scenes: [], project: empty, widgets: [saved] }).catch(() =>
    session.notify("Couldn’t export widget."),
  );
}
