import { batchesFor } from "../../../shared/scene/output.js";
import type { Project } from "../../../shared/scene/scene.js";
import { restoreAssetBlobs } from "../../state/asset-store.js";
import { decodeImages } from "../../state/project-files.js";
import { projectImageIds } from "../../state/project-images.js";
import type { State } from "../obs/use-output.js";
import type { Session } from "../session.js";
import type { DocumentState } from "../use-history.js";
import type { Studio } from "../use-studio.js";
import type { Backup, Contents } from "./backup.js";
import { type DraftPolicy, planScenes } from "./import-scenes.js";
import { obsDocument, planWidgets, type SceneChoice } from "./project-transfer.js";
import { commitImport } from "./storage.js";

function projects(data: Contents): Project[] {
  return [data.project, ...(data.widgets ?? []).map((widget) => widget.document.project)];
}

async function importImages(file: Backup, selected: Contents) {
  const blobs = await decodeImages(projects(file), file.images);
  const used = new Set(projects(selected).flatMap((project) => [...projectImageIds(project)]));
  for (const id of blobs.keys()) if (!used.has(id)) blobs.delete(id);

  // Assets are content-addressed in a separate database. Store them before referencing them.
  await restoreAssetBlobs(blobs);
}

export interface ImportPlan {
  file: Backup;
  selected: Contents;
  choices: SceneChoice[];
  policy: DraftPolicy;
}

export async function importProject(
  plan: ImportPlan,
  output: State,
  studio: Studio,
  current: () => boolean,
) {
  const { session } = output;
  const { file, selected, choices } = plan;
  const changes = new Map<string, unknown>();
  const { entries, selected: index } = planWidgets(
    session.widgets.list,
    selected.widgets ?? [],
    changes,
  );
  await importImages(file, selected);
  if (!current()) throw Error("The project changed. Reopen the import.");

  if (choices.length) await applyScenes(plan, output, studio, changes, current);
  else await commitImport(changes);

  if (index >= 0) session.widgets.install(entries, index);
  studio.cancel();
  if (!choices.length && index >= 0 && session.screen === "obs") session.go("manual");
}

function checkOutputs({ session, outputs }: State, choices: SceneChoice[]) {
  for (const { key } of choices) {
    const index = session.obsScenes.findIndex((scene) => scene.key === key);
    const scene = session.obsScenes[index];
    if (!scene) throw Error("The destination scene changed.");
    const count = session.video?.outputItems.get(scene.name)?.size ?? 0;
    const previous = outputs[index];
    // Publishing an incomplete snapshot could prune sources we couldn't restore.
    if (count && (!previous || batchesFor(previous.project).size < count))
      throw Error(`Cannot read all decorations in ${scene.name}. Refresh OBS scenes first.`);
  }
}

async function applyScenes(
  { selected, choices, policy }: ImportPlan,
  output: State,
  studio: Studio,
  changes: Map<string, unknown>,
  current: () => boolean,
) {
  const { session, outputs } = output;
  const { obsScenes: scenes, obsHistory: history } = session;
  if (!session.connected || !history || !session.writable || output.syncing)
    throw Error("Wait for OBS to finish syncing and try again.");

  checkOutputs(output, choices);
  const local = obsDocument(session).project;
  const { project, next, pending } = planScenes(
    local,
    scenes,
    outputs,
    selected.project,
    choices,
    policy,
  );
  const draft = {
    scene: scenes.findIndex((scene) => scene.key === choices[0]?.key),
    id: "",
    project,
  };
  changes.set(session.obsDraftKey, { ...draft, keys: scenes.map((s) => s.key), clean: [] });

  let saved = false;
  function check() {
    if (!current()) throw Error("The project changed. Reopen the import.");
  }

  async function prepare() {
    check();
    await commitImport(changes);
    saved = true;
    openDraft(draft, session, studio);
  }

  try {
    await output.commit(next, "edit", { prepare, check, pending });
  } catch (error) {
    if (!saved) throw error;
    const names = [...pending].map((i) => scenes[i]?.name).join(", ");
    const message = error instanceof Error ? error.message : "Connection failed.";
    session.reportImportFailure(`OBS did not confirm changes to ${names}. ${message}`);
    session.refresh();
  }

  if (session.screen === "manual" && current()) session.go("obs");
}

function openDraft(draft: DocumentState, session: Session, studio: Studio) {
  const { obsHistory: history, obsScenes: scenes } = session;
  if (!history) return;
  if (session.screen === "obs") studio.stage(draft);
  else {
    history.last = draft;
    history.scenes = scenes;
    history.published = session.video?.published;
    history.focus = undefined;
    history.forward = [];
    history.back = [];
    history.backSelection = [];
    history.forwardSelection = [];
  }
}
