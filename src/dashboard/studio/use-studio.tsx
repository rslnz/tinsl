import { useEffect, useMemo, useState } from "react";
import { containProject, containProjectItems } from "../../shared/geometry/contain.js";
import type { Point2D } from "../../shared/index.js";
import {
  blank,
  custom,
  decorationName,
  H,
  isEmptyShape,
  type Placement,
  type Project,
  type Source,
  type Style,
  screen,
  sourceKey,
  W,
} from "../../shared/scene/scene.js";
import type { WidgetLayout } from "../../shared/widget/layout.js";
import { lineEdge, onLine } from "../../shared/widget/layout.js";
import { syncProjectDividers } from "../../shared/zones/dividers.js";
import { selectContour } from "../frame-selection.js";
import { useNavigation, useNavigationField } from "../state/navigation.js";
import { IconTrash, IconUndo } from "../ui/icons.js";
import { editPath } from "./canvas/path-history.js";
import { sameProject } from "./obs/merge-published.js";
import { useWidgetSave } from "./persistence/widget-storage.js";
import { useScenes } from "./scene-context.js";
import type { Session } from "./session.js";
import s from "./studio.module.css";
import { drawingCommands, resizeCircles, styleCommands } from "./studio-commands.js";
import { useEditing } from "./use-editing.js";
import { type DocumentState, useHistory, type WorkspaceHistory } from "./use-history.js";
import { withStyle } from "./widget-copy.js";

function placementActions(
  doc: DocumentState,
  style: Style | undefined,
  update: (next: DocumentState) => void,
  cancel: () => void,
) {
  const { project } = doc;

  function copy(list: Placement[], linked: boolean) {
    if (!style) return;

    const styles = { ...project.styles };
    const added = list.map((p) => {
      if (linked) return p;

      styles[p.id] = structuredClone(style);
      return { ...p, style: p.id };
    });
    const first = added[0];
    if (!first) return;

    update({
      scene: first.scene,
      id: first.id,
      project: { styles, items: [...project.items, ...added] },
    });

    cancel();
  }

  function applyStyle(item: Placement, source: Style) {
    if (project.styles[item.style]?.kind !== source.kind) return;

    update({ ...doc, project: withStyle(project, item, source) });
  }

  return { copy, applyStyle };
}

function nextSelection(doc: DocumentState, removed: Placement, remaining: Placement[]) {
  if (doc.scene !== blank) return "";

  const selectable = remaining.filter((item) => !isEmptyShape(item));
  const index = doc.project.items.findIndex((item) => item.id === removed.id);
  return (selectable[index] ?? selectable.at(-1))?.id ?? "";
}

function useDeletion(
  doc: DocumentState,
  update: (d: DocumentState) => void,
  cancel: () => void,
  step: () => void,
  target: (src: Source) => void,
) {
  const [notice, show] = useState<{ project: Project; label: string } | null>(null);

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => show(null), 5000);

    return () => clearTimeout(timer);
  }, [notice]);

  function remove(item: Placement) {
    const keepShape =
      Boolean(item.contour) &&
      item.suspended === undefined &&
      !isEmptyShape(item) &&
      !doc.project.items.some((p) => p.id !== item.id && p.contour === item.contour);
    const items = keepShape
      ? doc.project.items.map((p) =>
          p.id === item.id ? { ...p, style: "", name: undefined, hidden: false } : p,
        )
      : doc.project.items.filter((p) => p.id !== item.id);
    const styles = { ...doc.project.styles };
    const label = decorationName(item, doc.project);

    if (item.style && !items.some((p) => p.style === item.style)) delete styles[item.style];

    const project = { items, styles };

    const selected = doc.id === item.id;
    const id = selected ? nextSelection(doc, item, items) : doc.id;
    update({ ...doc, id, project });

    if (selected) {
      cancel();

      if (
        doc.scene !== blank &&
        (!custom(item.target) ||
          items.some(
            (p) => p.scene === doc.scene && sourceKey(item.target) === sourceKey(p.target),
          ))
      )
        target(item.target);
    }

    show({ project, label });
  }

  const message =
    notice && sameProject(notice.project, doc.project) ? (
      <div className={s.undoToast} role="status">
        <IconTrash size={15} />
        {notice.label} removed
        <button
          type="button"
          aria-label="Undo removal"
          onClick={() => {
            show(null);
            cancel();
            step();
          }}
        >
          <IconUndo size={14} />
          Undo
        </button>
      </div>
    ) : null;

  return { message, remove };
}

const DEFAULT_CANVAS_SIZE = { width: W, height: H };

export function useStudio(session: Session, history: WorkspaceHistory) {
  const raw = useHistory(session, history);
  const size = raw.doc.layout?.size ?? session.video;
  const canvasSize = size ?? DEFAULT_CANVAS_SIZE;
  const projectWithZones = useMemo(
    () => syncProjectDividers(raw.doc.project, canvasSize),
    [raw.doc.project, canvasSize],
  );
  const update: typeof raw.update = (next, record) => {
    const activeLayout = next.layout ?? raw.doc.layout;
    const activeSize = activeLayout?.size ?? canvasSize;
    const project =
      activeLayout && !activeLayout.auto && activeLayout.contain
        ? containProject(next.project, activeLayout.size)
        : !activeLayout
          ? containProjectItems(next.project, activeSize, projectWithZones)
          : next.project;
    raw.update(project === next.project ? next : { ...next, project }, record);
  };

  const controls = { ...raw, update, doc: { ...raw.doc, project: projectWithZones } };
  const widgetIssue = useWidgetSave(
    session.screen === "manual" ? session.widgets.current : undefined,
    session.widgets.onConflict,
  );

  const { doc, canUndo, canRedo, undoTitle } = controls;
  const { scene, project, id, layout } = doc;

  const { scenes } = useScenes();

  const items = useMemo(
    () =>
      project.items.filter((i) => i.scene === scene).map((entry) => onLine(entry, layout?.size)),
    [project, scene, layout],
  );

  const item = items.find((i) => i.id === id);
  const style = item && project.styles[item.style];
  const documentKey = session.draftKey || session.widgets.current?.file.key;
  const navigation = useNavigation(
    JSON.stringify([documentKey, scenes[scene]?.key, id, style?.kind]),
  );
  const editing = useEditing(controls, history, item, style);
  const { cancel, target, anchor } = editing;
  useNavigationField(
    "source",
    !item && anchor ? sourceKey(anchor) : undefined,
    (key) => {
      if (item || layout) return;
      const source = [
        screen,
        ...(scenes[scene]?.sources ?? []),
        ...items.map((entry) => entry.target),
      ].find((entry) => sourceKey(entry) === key);
      if (source) target(source);
    },
    navigation,
  );

  const styles = project.styles;

  const deletion = useDeletion(doc, update, cancel, editing.step, target);

  const [sourceContainPrefs, setSourceContainPrefs] = useState<Record<string, boolean>>({});
  const containFor = (src: Source) => {
    const key = sourceKey(src);
    const owned = items.filter((entry) => sourceKey(entry.target) === key);
    if (owned.length > 0) return owned.every((entry) => entry.contain);
    return Boolean(sourceContainPrefs[`${scene}:${key}`]);
  };

  const setSourceContain = (src: Source, next: boolean) => {
    const key = sourceKey(src);
    setSourceContainPrefs((prev) => ({ ...prev, [`${scene}:${key}`]: next }));
    const owned = project.items.some(
      (entry) => entry.scene === scene && sourceKey(entry.target) === key,
    );
    if (!owned) return;

    const nextItems = project.items.map((entry) =>
      entry.scene === scene && sourceKey(entry.target) === key
        ? { ...entry, contain: next || undefined }
        : entry,
    );
    update({ ...doc, project: { ...project, items: nextItems } });
  };

  return {
    ...editing,
    cutoutClipboard: session.sidebar.cutoutClipboard,
    copyCutout: session.sidebar.copyCutout,
    notify: session.notify,
    ...doc,
    navigation,
    containFor,
    setSourceContain,
    discardPreview: raw.discardPreview,
    canvasSize,
    line: lineEdge(layout?.size),
    editPath(points: Point2D[], closed?: boolean, record = true) {
      const next = editPath(doc, item, points, closed, canvasSize);
      if (next === doc) return;

      if (
        points.length !== item?.points?.length ||
        (closed !== undefined && closed !== item?.closed)
      )
        editing.select(
          editing.selection?.edit === "contour" && item ? selectContour(item.id) : null,
        );

      update(next, record);
    },
    configure(next: WidgetLayout) {
      const sameFrame =
        next.auto === doc.layout?.auto &&
        next.shape === doc.layout?.shape &&
        next.size.width === doc.layout?.size.width &&
        next.size.height === doc.layout?.size.height;
      if (!sameFrame) cancel();
      update({ ...doc, layout: next, project: resizeCircles(doc, next) });
    },
    stage: (doc: DocumentState) => raw.update(doc, true, false),
    edited: controls.edited,
    historyRevision: controls.historyRevision,
    ...deletion,
    ...drawingCommands(controls, editing, items, scenes[scene]?.sources, canvasSize, containFor),
    ...styleCommands(controls, item, canvasSize),
    ...placementActions(doc, style, update, cancel),
    canUndo,
    canRedo,
    undoTitle,
    issue: widgetIssue,
    items,
    item,
    style,
    styles,
    update,
  };
}

export type Studio = ReturnType<typeof useStudio>;
