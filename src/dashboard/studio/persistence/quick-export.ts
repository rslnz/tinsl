import type { Project } from "../../../shared/scene/scene.js";
import type { Session } from "../session.js";
import { downloadBackup } from "./backup.js";
import {
  hasSceneContent,
  inventory,
  type ObsWorkspace,
  obsDocument,
  subset,
} from "./project-transfer.js";
import { empty } from "./storage.js";
import { type LocalWidget, serializeWidget } from "./widget-storage.js";

type Notices = Pick<Session, "notify">;

export function exportScene(session: ObsWorkspace & Notices, index: number, project?: Project) {
  const scenes = session.obsScenes;
  const source = project ?? obsDocument(session).project;
  const data = subset({ scenes, project: source }, new Set([index]), new Set());
  if (!hasSceneContent(data.project)) return session.notify("No decorations to export.");
  void downloadBackup(data, "tinsl-scene.json").catch(() =>
    session.notify("Couldn’t export scene."),
  );
}

export function exportWidget(session: Notices, widget: LocalWidget) {
  const saved = serializeWidget(widget);
  if (!saved) return;
  void downloadBackup({ scenes: [], project: empty, widgets: [saved] }, "tinsl-widget.json").catch(
    () => session.notify("Couldn’t export widget."),
  );
}

export function exportAllWidgets(session: Pick<Session, "notify" | "widgets">) {
  const widgets = session.widgets.list.flatMap((entry) => serializeWidget(entry) ?? []);
  if (!widgets.length) return session.notify("No widgets to export.");

  const skipped = session.widgets.incompatible.length;
  void downloadBackup({ scenes: [], project: empty, widgets }, "tinsl-widgets.json")
    .then(() => {
      if (skipped > 0)
        session.notify(`Exported ${widgets.length} widgets (${skipped} incompatible skipped).`);
    })
    .catch(() => session.notify("Couldn’t export widgets. Check that all images are available."));
}

export function exportAllScenes(session: Pick<Session, "notify" | "obsScenes">, project: Project) {
  const data = inventory({ scenes: session.obsScenes, project });
  if (!data.scenes.length || !hasSceneContent(data.project))
    return session.notify("No OBS decorations to export.");
  void downloadBackup(data, "tinsl-obs.json").catch(() =>
    session.notify("Couldn’t export OBS scenes. Check that all images are available."),
  );
}
