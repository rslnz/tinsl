import { useLayoutEffect, useReducer, useRef, useState } from "react";
import { blank, type Project, type Scene, type Source } from "../../shared/scene/scene.js";
import type { WidgetLayout } from "../../shared/widget/layout.js";
import type { FrameSelection } from "../frame-selection.js";
import { restoreFocus } from "./canvas/path-history.js";
import { editedScenes } from "./obs/auto-apply.js";
import { loadDocument } from "./obs/drafts.js";
import { mergePublished, sameProject } from "./obs/merge-published.js";
import { reconcileDocument } from "./obs/reconcile.js";
import { empty } from "./persistence/storage.js";
import { type SceneList, useScenes } from "./scene-context.js";
import type { Session, Workspace } from "./session.js";

export type DocumentState = { layout?: WidgetLayout; project: Project; scene: number; id: string };

export function initialDocument(workspace: Workspace, program: number): DocumentState {
  return { project: empty, scene: workspace === "manual" ? blank : program, id: "" };
}

export interface WorkspaceHistory {
  scenes?: Scene[];
  published?: Map<string, Project>;
  last?: DocumentState;
  focus?: { anchor?: Source; selection: FrameSelection | null };
  back: DocumentState[];
  forward: DocumentState[];
  backSelection?: (FrameSelection | null)[];
  forwardSelection?: (FrameSelection | null)[];
}

function pushSelection(history: WorkspaceHistory) {
  history.backSelection = [
    ...(history.backSelection ?? []).slice(-39),
    history.focus?.selection ?? null,
  ];
  history.forwardSelection = [];
}

function takeEntry(history: WorkspaceHistory, doc: DocumentState, redo: boolean) {
  const value = (redo ? history.forward : history.back).pop();
  if (!value) return;

  const from = redo ? history.forwardSelection : history.backSelection;
  const restored = from?.pop() ?? null;
  const current = history.focus?.selection ?? null;

  if (redo) history.backSelection = [...(history.backSelection ?? []), current];
  else history.forwardSelection = [...(history.forwardSelection ?? []), current];

  return restoreFocus(doc, value, current, restored);
}

function undoTitle(key: string, history: WorkspaceHistory, scenes: Scene[]) {
  const last = history.back.at(-1);
  return key && last ? `Undo · ${scenes[last.scene]?.name}` : "Undo";
}

// Only compare archives once per catalog refresh, not for every undo snapshot.
function alignScenes(previous: Scene[], published: WorkspaceHistory["published"], list: SceneList) {
  const changed = new Map<string, Project>();
  for (const [key, next] of list.published ?? []) {
    const old = published?.get(key);
    if (!old || !sameProject(old, next)) changed.set(key, next);
  }

  const updates = { ...list, published: changed };
  return (doc: DocumentState) => {
    const next = changed.size ? mergePublished(doc, previous, published, updates) : doc;
    return reconcileDocument(next, previous, list);
  };
}

export function useHistory(
  { screen: workspace, draftKey: key, editWidget }: Session,
  history: WorkspaceHistory,
) {
  const list = useScenes();
  const { scenes, program } = list;

  const [doc, set] = useState<DocumentState>(() => {
    const initial = initialDocument(workspace, program);

    return history.last ?? (key ? loadDocument(key, initial, list) : initial);
  });
  const last = useRef(doc);
  const [edited, mark] = useState<string[]>([]);
  const [historyRevision, advance] = useReducer((n: number) => n + 1, 0);

  useLayoutEffect(() => {
    const previous = history.scenes;
    const published = history.published;
    history.published = list.published;
    history.scenes = scenes;
    if (workspace !== "obs") return;

    // Applying a restored draft may be the first action, before any edit or selection.
    history.last ??= last.current;
    if (!previous || previous === scenes) return;

    // Undo and redo must not interpret a layer recovered after the edit as a deletion.
    const align = alignScenes(previous, published, list);
    history.back = history.back.map(align);
    history.forward = history.forward.map(align);

    const next = align(doc);
    last.current = last.current === doc ? next : align(last.current);
    history.last = last.current;
    set(next);
  }, [doc, history, list, scenes, workspace]);

  function save(next: DocumentState) {
    last.current = next;
    history.last = next;
    set(next);
  }

  function update(next: DocumentState, record = true, publish = true) {
    if (doc.layout && !next.layout) next = { ...next, layout: doc.layout };

    if (key) mark(publish ? editedScenes(doc.project, next.project, scenes) : []);

    if (!record) {
      set(next);
      return;
    }

    if (!key) editWidget({ before: last.current, after: next });

    history.back = [...history.back.slice(-39), last.current];
    history.forward = [];
    pushSelection(history);
    save(next);
  }

  function step(redo = false) {
    const entry = takeEntry(history, doc, redo);
    if (!entry) return;

    if (key) mark(editedScenes(doc.project, entry.doc.project, scenes));
    else editWidget({ before: last.current, after: entry.doc });

    (redo ? history.back : history.forward).push(last.current);
    advance();
    save(entry.doc);
    return entry;
  }

  return {
    doc,
    historyRevision,
    edited,
    save,
    update,
    step,
    discardPreview() {
      if (doc !== last.current) update(last.current, false);
    },
    undoTitle: undoTitle(key, history, scenes),
    canUndo: !!history.back.length,
    canRedo: !!history.forward.length,
  };
}
