import { type FocusEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import {
  custom,
  isItemHidden,
  needsArea,
  type Placement,
  type Source,
  type Style,
  sourceKey,
} from "../../shared/scene/scene.js";

import { activeSelection, type FrameSelection } from "../frame-selection.js";
import { loadFrameSelection, saveFrameSelection } from "../state/ui-prefs.js";
import { historyStep } from "./canvas/path-history.js";
import type { CutoutFocus } from "./cutout-editor.js";
import type { Backup } from "./persistence/backup.js";
import { useScenes } from "./scene-context.js";
import type { DocumentState, useHistory, WorkspaceHistory } from "./use-history.js";

export function hoveredIndex(part: number | string | null | undefined, prefix: string) {
  return typeof part === "string" && part.startsWith(prefix)
    ? Number(part.slice(prefix.length))
    : undefined;
}

function restoreAnchor(src: Source, items: Placement[], target: (s: Source) => void) {
  if (!custom(src)) return target(src);

  const match = items.find((i) => sourceKey(i.target) === sourceKey(src));

  if (match) target(match.target);
}

function useSceneVisits(
  doc: DocumentState,
  selection: FrameSelection | null,
  anchor: Source | undefined,
  cancel: () => void,
  select: (value: FrameSelection | null) => void,
  target: (value: Source) => void,
  navigate: HistoryControls["navigate"],
) {
  const { scenes } = useScenes();
  const visits = useRef(
    new Map<string, { id: string; selection: FrameSelection | null; anchor?: Source }>(),
  );

  return (scene: number, focusFirst = true) => {
    visits.current.set(scenes[doc.scene]?.key ?? "", { id: doc.id, selection, anchor });
    cancel();

    const visit = visits.current.get(scenes[scene]?.key ?? "");
    const items = doc.project.items.filter((i) => i.scene === scene);
    const selected = visit ? items.find((i) => i.id === visit.id) : items[0];

    if (focusFirst && visit?.anchor) restoreAnchor(visit.anchor, items, target);
    if (focusFirst && selected && visit) select(visit.selection);

    navigate(focusFirst ? (selected?.id ?? "") : "", scene);
  };
}

type Part = number | `neon:${number}` | "entire" | `stop:${number}` | `cut:${number}`;

function usePartHover() {
  const [hoveredPart, setHoveredPart] = useState<Part | null>(null);

  function partEvents(part: Part) {
    return {
      "data-hover": hoveredPart === part,
      onPointerEnter(e: PointerEvent) {
        if (!e.buttons && e.pointerType !== "touch") setHoveredPart(part);
      },
      onPointerLeave: () => setHoveredPart(null),
      onFocus(e: FocusEvent) {
        if (e.target.matches(":focus-visible")) setHoveredPart(part);
      },
      onBlur: () => setHoveredPart(null),
    };
  }

  return { hoveredPart, setHoveredPart, partEvents };
}

export type PartHover = ReturnType<typeof usePartHover>;

export interface SelectionControls {
  selection: FrameSelection | null;
  select: (next: FrameSelection | null) => void;
}

type HistoryControls = Pick<ReturnType<typeof useHistory>, "doc" | "navigate" | "step">;

function useCutouts(item: Placement | undefined, style: Style | undefined, hidden: boolean) {
  const [mask, showCutout] = useState<CutoutFocus | null>(null);
  const prevHidden = useRef(hidden);

  useEffect(() => {
    const becameHidden = !prevHidden.current && hidden;
    prevHidden.current = hidden;
    if (becameHidden) showCutout(null);
  }, [hidden]);

  const cutout =
    mask &&
    mask.owner === item?.id &&
    style &&
    needsArea(style.kind) &&
    ((mask.draft && !hidden) || item.cutouts?.some((c) => c.id === mask.id))
      ? mask
      : null;
  if (mask && !cutout) showCutout(null);

  return {
    cutout,
    showCutout,
  };
}

export function useEditing(
  { doc, navigate, step }: HistoryControls,
  history: WorkspaceHistory,
  item?: Placement,
  style?: Style,
) {
  const [modal, open] = useState<"transfer" | "export" | "reset" | { backup: Backup } | null>(null);

  const [requested, setSelection] = useState<FrameSelection | null>(
    () => history.focus?.selection ?? loadFrameSelection(),
  );
  const selection = activeSelection(requested, item, style);
  if (item && selection !== requested) setSelection(selection);

  const [previewRotation, setPreviewRotation] = useState<number>();
  const hover = usePartHover();
  const hidden = Boolean(item && isItemHidden(item, doc.project));
  const masks = useCutouts(item, style, hidden);

  const [selected, target] = useState<Source | undefined>(history.focus?.anchor);
  const { scenes } = useScenes();
  const anchor =
    selected?.input && !custom(selected)
      ? scenes[doc.scene]?.sources.find((source) => source.id === selected.id)
      : selected;

  const hasItem = Boolean(item);
  useEffect(() => {
    history.focus = { selection, anchor };
    if (hasItem) saveFrameSelection(selection);
  }, [history, selection, anchor, hasItem]);

  function select(next: FrameSelection | null) {
    setSelection(next);
    hover.setHoveredPart(null);
    setPreviewRotation(undefined);
  }

  function cancel() {
    masks.showCutout(null);
    select(null);
    target(undefined);

    open(null);
  }

  function focus(id: string, src?: Source, nextSelection?: FrameSelection | null) {
    cancel();
    target(src);
    if (nextSelection) select(nextSelection);
    navigate(id);
  }

  const go = useSceneVisits(doc, selection, anchor, cancel, select, target, navigate);

  return {
    modal,
    open,
    selection,
    select,
    ...hover,
    ...masks,
    sceneSources: scenes[doc.scene]?.sources ?? [],
    previewRotation,
    setPreviewRotation,
    anchor,
    target,
    step: historyStep(step, doc, cancel, select),
    cancel,
    focus,
    go,
  };
}
