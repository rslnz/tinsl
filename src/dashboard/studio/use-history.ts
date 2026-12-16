import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { blank, type Project, type Scene, type Source } from "../../shared/scene/scene.js";
import type { WidgetLayout } from "../../shared/widget/layout.js";
import type { FrameSelection } from "../frame-selection.js";
import { editedScenes } from "./obs/auto-apply.js";
import { loadDocument, saveDocument } from "./obs/drafts.js";
import { mergePublished } from "./obs/merge-published.js";
import { reconcileDocument } from "./obs/reconcile.js";
import { empty, hasUnsavedChanges } from "./persistence/storage.js";
import { useScenes } from "./scene-context.js";
import type { Workspace } from "./session.js";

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

function stepSelection(history: WorkspaceHistory, redo: boolean) {
  const from = redo ? history.forwardSelection : history.backSelection;
  const restored = from?.pop() ?? null;
  const current = history.focus?.selection ?? null;

  if (redo) history.backSelection = [...(history.backSelection ?? []), current];
  else history.forwardSelection = [...(history.forwardSelection ?? []), current];

  return restored;
}

function useDraftSave(key: string, doc: DocumentState, history: WorkspaceHistory) {
  const { scenes, writable } = useScenes();
  const [issue, error] = useState(() => hasUnsavedChanges(key));

  useEffect(() => {
    if (!key || writable === false || doc !== history.last) return;

    let active = true;

    void saveDocument(key, doc, scenes).then((saved) => {
      if (active) error(!saved);
    });

    return () => {
      active = false;
    };
  }, [key, doc, scenes, history, writable]);

  return issue;
}

export function useHistory(workspace: Workspace, history: WorkspaceHistory) {
  const list = useScenes();
  const { scenes, program, scope } = list;

  const key = workspace === "obs" ? `project-${scope}` : "";

  const [doc, set] = useState<DocumentState>(() => {
    const initial = initialDocument(workspace, program);

    return history.last ?? (key ? loadDocument(key, initial, list) : initial);
  });
  const last = useRef(doc);
  const [edited, mark] = useState<string[]>([]);

  useLayoutEffect(() => {
    const previous = history.scenes;
    const published = history.published;
    history.published = list.published;
    history.scenes = scenes;
    if (!previous || previous === scenes || workspace !== "obs") return;

    const align = (value: DocumentState) => reconcileDocument(value, previous, list);
    history.back = history.back.map(align);
    history.forward = history.forward.map(align);

    const next = align(mergePublished(doc, previous, published, list));
    last.current = last.current === doc ? next : align(last.current);
    history.last = last.current;
    set(next);
  }, [doc, history, list, scenes, workspace]);

  const issue = useDraftSave(key, doc, history);

  function save(next: DocumentState) {
    last.current = next;
    history.last = next;
    set(next);
  }

  function update(next: DocumentState, record = true) {
    if (doc.layout && !next.layout) next = { ...next, layout: doc.layout };

    if (key) mark(editedScenes(doc.project, next.project, scenes));

    if (!record) {
      set(next);
      return;
    }

    history.back = [...history.back.slice(-39), last.current];
    history.forward = [];
    pushSelection(history);
    save(next);
  }

  function step(redo = false) {
    const value = (redo ? history.forward : history.back).pop();
    if (!value) return;

    const restored = stepSelection(history, redo);

    if (key) mark(editedScenes(doc.project, value.project, scenes));

    (redo ? history.back : history.forward).push(last.current);
    save(value);
    return { doc: value, selection: restored };
  }

  return {
    doc,
    edited,
    save,
    update,
    step,
    issue,
    discardPreview() {
      if (doc !== last.current) update(last.current, false);
    },
    undoTitle:
      key && history.back.length
        ? `Undo · ${scenes[history.back[history.back.length - 1]?.scene ?? doc.scene]?.name}`
        : "Undo",
    canUndo: !!history.back.length,
    canRedo: !!history.forward.length,
  };
}
