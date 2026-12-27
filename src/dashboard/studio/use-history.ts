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

function refreshHistory(history: WorkspaceHistory, list: SceneList, saved: DocumentState) {
  const { scenes } = list;
  const previous = history.scenes;
  const published = history.published;
  history.published = list.published;
  history.scenes = scenes;

  // Applying a restored draft may be the first action, before any edit or selection.
  history.last ??= saved;
  if (!previous || previous === scenes) return;

  // Undo and redo must not interpret a layer recovered after the edit as a deletion.
  const align = alignScenes(previous, published, list);
  history.back = history.back.map(align);
  history.forward = history.forward.map(align);

  return align;
}

function editTargetChanged(before: DocumentState, after: DocumentState) {
  return (
    before.scene !== after.scene ||
    before.id !== after.id ||
    before.project.items.length !== after.project.items.length ||
    !sameProject(before.project, after.project)
  );
}

function useWorkspaceDocument(
  workspace: Workspace,
  key: string,
  history: WorkspaceHistory,
  list: SceneList,
) {
  const { scenes, program } = list;

  const [{ doc, previewing }, set] = useState(() => {
    const initial = initialDocument(workspace, program);
    const doc = history.last ?? (key ? loadDocument(key, initial, list) : initial);
    return { doc, previewing: false };
  });
  const last = useRef(doc);
  const preview = useRef<DocumentState | null>(null);
  const [edited, mark] = useState<string[]>([]);
  const [historyRevision, advance] = useReducer((n: number) => n + 1, 0);

  useLayoutEffect(() => {
    if (workspace !== "obs") return;
    const align = refreshHistory(history, list, last.current);
    if (!align) return;

    const current = preview.current ?? last.current;
    const next = align(current);
    last.current = last.current === current ? next : align(last.current);
    history.last = last.current;

    // A drag started with the previous scene indices and source geometry.
    // Ignore no-op notifications from OBS, including our own auto-apply.
    if (editTargetChanged(current, next)) {
      if (preview.current) mark(editedScenes(next.project, last.current.project, scenes));
      preview.current = null;
      advance();
    } else if (preview.current) preview.current = next;
    set({ doc: preview.current ?? last.current, previewing: preview.current !== null });
  }, [history, list, scenes, workspace]);

  function transition(
    next: DocumentState,
    action: "preview" | "commit" | "restore" | "navigate",
    publish = true,
  ) {
    const previous = preview.current ?? last.current;
    if (key && (action !== "navigate" || preview.current))
      mark(publish ? editedScenes(previous.project, next.project, scenes) : []);

    if (action === "preview") preview.current = next;
    else {
      preview.current = null;
      last.current = next;
      history.last = next;
    }

    set({ doc: next, previewing: action === "preview" });
  }

  function discardPreview() {
    if (preview.current) transition(last.current, "restore");
  }

  function navigate(id: string, scene = last.current.scene) {
    if (preview.current) advance();
    transition({ ...last.current, scene, id }, "navigate");
  }

  return {
    doc,
    previewing,
    last,
    transition,
    navigate,
    discardPreview,
    edited,
    historyRevision,
    advance,
  };
}

// Commands often provide only the selection and project. Editor instances
// are scoped to one widget or OBS workspace.
export function documentEdit(current: DocumentState, next: DocumentState): DocumentState {
  if (current.scene !== next.scene) return next;
  const { scene: _scene, id: _id, project: _project, layout, ...fields } = current;
  if (layout && !next.layout) return { ...fields, ...next, layout };
  return Object.keys(fields).length ? { ...fields, ...next } : next;
}

export function useHistory(
  { screen, draftKey: key, editWidget }: Pick<Session, "screen" | "draftKey" | "editWidget">,
  history: WorkspaceHistory,
) {
  const list = useScenes();
  const { scenes } = list;
  const {
    doc,
    previewing,
    last,
    transition,
    navigate,
    discardPreview,
    edited,
    historyRevision,
    advance,
  } = useWorkspaceDocument(screen, key, history, list);

  function update(next: DocumentState, record = true, publish = true) {
    next = documentEdit(doc, next);

    if (record) {
      if (!key) editWidget({ before: last.current, after: next });
      history.back = [...history.back.slice(-39), last.current];
      history.forward = [];
      pushSelection(history);
    }

    transition(next, record ? "commit" : "preview", publish);
  }

  function step(redo = false) {
    const entry = takeEntry(history, last.current, redo);
    if (!entry) return;

    if (!key) editWidget({ before: last.current, after: entry.doc });

    (redo ? history.back : history.forward).push(last.current);
    advance();
    transition(entry.doc, "restore");
    return entry;
  }

  return {
    doc,
    previewing,
    historyRevision,
    edited,
    navigate,
    update,
    step,
    discardPreview,
    undoTitle: undoTitle(key, history, scenes),
    canUndo: !!history.back.length,
    canRedo: !!history.forward.length,
  };
}
