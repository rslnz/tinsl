import { UnsupportedDecorations } from "../../../shared/decoration-format.js";
import type { Project } from "../../../shared/scene/scene.js";
import { unpackImages } from "../../state/project-files.js";
import { savedDraft } from "../obs/drafts.js";
import type { State } from "../obs/use-output.js";
import type { Session } from "../session.js";
import { documentEdit } from "../use-history.js";
import type { Studio } from "../use-studio.js";
import { type Backup, type Contents, parseBackup } from "./backup.js";
import { applyImportedScenes, type ImportMode } from "./import-scenes.js";
import { hasSceneContent, obsDocument, planWidgets, type SceneChoice } from "./project-transfer.js";
import { commitImport, empty } from "./storage.js";

function projects(data: Contents): Project[] {
  return [data.project, ...(data.widgets ?? []).map((widget) => widget.document.project)];
}

async function readBackupFile(file: File): Promise<Backup> {
  return parseBackup(JSON.parse(await file.text()));
}

async function importImages(file: Backup, selected: Contents) {
  // Assets are content-addressed in a separate database. Store them before referencing them.
  await unpackImages(projects(selected), file.images, false);
}

interface ImportPlan {
  file: Backup;
  selected: Contents;
  choices: SceneChoice[];
  mode: ImportMode;
}

export async function importProject(
  plan: ImportPlan,
  output: Pick<State, "session" | "outputs">,
  studio: Pick<Studio, "project" | "scene" | "cancel" | "update">,
  current: () => boolean,
) {
  const { session, outputs } = output;
  const { obsScenes: scenes, obsHistory: history } = session;
  const { file, selected, choices, mode } = plan;
  if (!choices.length) return;
  if (!session.connected || !history || !session.writable)
    throw Error("Connect to OBS to import scenes.");

  await importImages(file, selected);
  if (!current()) throw Error("The project changed. Reopen the import.");

  const inactive = session.screen === "obs" ? undefined : obsDocument(session);
  const project = applyImportedScenes(
    inactive?.project ?? studio.project,
    scenes,
    selected.project,
    choices.map((choice, i) => ({ ...choice, origin: selected.scenes[i]?.key })),
    mode,
    session.video,
  );

  const firstScene = scenes.findIndex((scene) => scene.key === choices[0]?.key);
  const nextScene = firstScene >= 0 ? firstScene : studio.scene;

  const next = { scene: nextScene, id: "", project };
  if (!inactive) {
    studio.cancel();
    studio.update(next);
  } else {
    const draft = documentEdit(inactive, next);
    await commitImport(new Map([[session.obsDraftKey, savedDraft(draft, scenes, outputs)]]));
    if (!current()) throw Error("The project changed. Reopen the import.");

    history.last = draft;
    history.scenes = scenes;
    history.published = session.video?.published;
    history.focus = undefined;

    history.forward = [];
    history.back = [];
    history.backSelection = [];
    history.forwardSelection = [];

    session.go("obs");
  }

  session.notify(choices.length === 1 ? "Scene imported" : `${choices.length} scenes imported`);
}

function widgetsImportedMessage(count: number, hasObsScenes: boolean) {
  const base = count === 1 ? "Widget imported" : `${count} widgets imported`;
  return hasObsScenes ? `${base}. Import OBS scenes in the OBS tab.` : base;
}

export async function importWidgetsFile(
  file: File,
  session: Session,
  studio?: Studio,
  current: () => boolean = () => true,
) {
  try {
    const backup = await readBackupFile(file);
    const widgets = backup.widgets ?? [];
    const hasObsDecorations = hasSceneContent(backup.project);

    if (!widgets.length) {
      session.notify(
        hasObsDecorations
          ? "This file contains OBS scenes. Import it in the OBS tab."
          : "No widgets in this file.",
      );
      return;
    }

    await importImages(backup, { ...backup, project: empty });
    if (!current()) return;
    if (session.screen === "obs" && !session.go("manual")) return;

    const changes = new Map<string, unknown>();
    const { entries, selected: index } = planWidgets(
      session.widgets.latestList(),
      widgets,
      changes,
      session.widgets.incompatible,
    );

    await commitImport(changes);
    if (!current()) return;
    if (index >= 0) session.widgets.install(entries, index);
    studio?.cancel();
    session.notify(widgetsImportedMessage(widgets.length, hasObsDecorations));
  } catch (error) {
    if (error instanceof UnsupportedDecorations) return session.warn(error.message);
    session.warn("Couldn’t import widgets. Check the file and browser storage.");
  }
}

export async function readObsBackupFile(
  file: File,
  session: Session,
  studio: Pick<Studio, "open">,
  current: () => boolean = () => true,
) {
  try {
    const backup = await readBackupFile(file);
    if (!current()) return;

    if (!hasSceneContent(backup.project)) {
      session.notify(
        backup.widgets?.length
          ? session.dock
            ? "Open Studio to import standalone widgets."
            : "This file contains widgets. Import it in the Widgets tab."
          : "No OBS scenes in this file.",
      );
      return;
    }

    if (backup.widgets?.length && !session.dock) {
      session.notify("Only OBS scenes are imported here. Import widgets in the Widgets tab.");
    }

    studio.open({ backup: { ...backup, widgets: undefined } });
  } catch (error) {
    if (error instanceof UnsupportedDecorations) return session.warn(error.message);
    session.warn("Couldn’t import the project. Check the file and browser storage.");
  }
}
