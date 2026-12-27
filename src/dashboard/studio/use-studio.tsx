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
  pruneHidden,
  type Source,
  type Style,
  screen,
  sourceKey,
  W,
} from "../../shared/scene/scene.js";
import type { WidgetLayout } from "../../shared/widget/layout.js";
import { isLayoutContained, lineEdge, onLine } from "../../shared/widget/layout.js";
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
      project: { ...project, styles, items: [...project.items, ...added] },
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

    const project = pruneHidden({ ...doc.project, items, styles });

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

type StudioSession = Pick<
  Session,
  "video" | "widgets" | "draftKey" | "screen" | "sidebar" | "notify" | "editWidget"
>;

function useDocument(session: StudioSession, history: WorkspaceHistory) {
  const raw = useHistory(session, history);
  const size = raw.doc.layout?.size ?? session.video;
  const width = size?.width ?? W;
  const height = size?.height ?? H;
  const canvasSize = useMemo(() => ({ width, height }), [width, height]);

  const projectWithZones = useMemo(
    () => syncProjectDividers(raw.doc.project, canvasSize),
    [raw.doc.project, canvasSize],
  );

  const update: typeof raw.update = (next, record, publish) => {
    const activeLayout = next.layout ?? raw.doc.layout;
    const project =
      activeLayout && isLayoutContained(activeLayout)
        ? containProject(next.project, activeLayout.size)
        : activeLayout
          ? next.project
          : containProjectItems(next.project, canvasSize, projectWithZones);

    raw.update(project === next.project ? next : { ...next, project }, record, publish);
  };

  return { ...raw, canvasSize, update, doc: { ...raw.doc, project: projectWithZones } };
}

function geometryCommands(
  {
    doc,
    update,
    canvasSize,
  }: Pick<ReturnType<typeof useDocument>, "doc" | "update" | "canvasSize">,
  item: Placement | undefined,
  editing: Pick<ReturnType<typeof useEditing>, "cancel" | "select" | "selection">,
) {
  return {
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
      if (!sameFrame) editing.cancel();
      update({ ...doc, layout: next, project: resizeCircles(doc.project, doc.layout, next) });
    },
  };
}

function useActiveScene(doc: DocumentState) {
  const { scene, project, id, layout } = doc;

  const { scenes } = useScenes();

  const items = useMemo(
    () =>
      project.items.filter((i) => i.scene === scene).map((entry) => onLine(entry, layout?.size)),
    [project.items, scene, layout?.size],
  );

  const item = items.find((i) => i.id === id);
  const style = item && project.styles[item.style];
  return { current: scenes[scene], items, item, style };
}

function useSourceNavigation(
  documentKey: string | undefined,
  { id, layout }: DocumentState,
  { current, items, item, style }: ReturnType<typeof useActiveScene>,
  editing: Pick<ReturnType<typeof useEditing>, "anchor" | "target">,
) {
  const navigation = useNavigation(JSON.stringify([documentKey, current?.key, id, style?.kind]));
  const { target, anchor } = editing;

  useNavigationField(
    "source",
    !item && anchor ? sourceKey(anchor) : undefined,
    (key) => {
      if (item || layout) return;
      const source = [
        screen,
        ...(current?.sources ?? []),
        ...items.map((entry) => entry.target),
      ].find((entry) => sourceKey(entry) === key);
      if (source) target(source);
    },
    navigation,
  );

  return navigation;
}

export function useStudio(session: StudioSession, history: WorkspaceHistory) {
  const controls = useDocument(session, history);
  const widgetIssue = useWidgetSave(
    session.screen === "manual" ? session.widgets.current : undefined,
    session.widgets.onConflict,
  );

  const { doc, canvasSize, update, canUndo, canRedo, undoTitle } = controls;
  const { project, layout } = doc;

  const active = useActiveScene(doc);
  const { current, items, item, style } = active;
  const { step, ...editing } = useEditing(controls, history, item, style);
  const { cancel, target } = editing;

  const documentKey = session.draftKey || session.widgets.current?.file.key;
  const navigation = useSourceNavigation(documentKey, doc, active, editing);
  const styles = project.styles;

  const deletion = useDeletion(doc, update, cancel, step, target);

  return {
    ...editing,
    cutoutClipboard: session.sidebar.cutoutClipboard,
    copyCutout: session.sidebar.copyCutout,
    notify: session.notify,
    ...doc,
    navigation,
    history: {
      canUndo,
      canRedo,
      undoTitle,
      step,
      edited: controls.edited,
      previewing: controls.previewing,
      revision: controls.historyRevision,
      discardPreview: controls.discardPreview,
    },
    canvasSize,
    line: lineEdge(layout?.size),
    ...geometryCommands(controls, item, editing),
    ...deletion,
    ...drawingCommands(controls, editing, items, current?.sources, canvasSize),
    ...styleCommands(controls, item, canvasSize),
    ...placementActions(doc, style, update, cancel),
    issue: widgetIssue,
    items,
    item,
    style,
    styles,
    update,
  };
}

export type Studio = ReturnType<typeof useStudio>;
