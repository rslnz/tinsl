import { type HTMLAttributes, type PointerEvent, useLayoutEffect, useMemo, useRef } from "react";
import { flushSync } from "react-dom";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { pointLine } from "../../../shared/geometry/point-shape.js";
import type { Point2D } from "../../../shared/index.js";
import {
  isEmptyShape,
  isItemHidden,
  isWeather,
  type Placement,
  pathOf,
  type Source,
  sourceKey,
} from "../../../shared/scene/scene.js";
import type { StandaloneOutput } from "../../../shared/widget/standalone-frame.js";
import { isPointEditing, multiSelect } from "../../frame-selection.js";
import type { CornersControl } from "../inspector/corner-tools.js";
import { ShortcutsPopover } from "../toolbar.js";
import type { Studio } from "../use-studio.js";
import { CanvasBgControl, useCanvasBg } from "./canvas-bg.js";
import { useCanvasGesture } from "./gesture.js";
import { CanvasGuides } from "./guides.js";
import { CanvasModeBar } from "./mode-bar.js";
import type { PathPreview } from "./path-editor.js";
import { PathPreviewActive } from "./player.js";
import { type StartCanvasDrag, useWindowDrag } from "./raf-drag.js";
import { StackNav, useSelection } from "./selection.js";
import s from "./stage.module.css";
import { IsolateControl, SceneSurface } from "./stage-layers.js";
import { previewStageItems, stagePoint, startParentDrag } from "./stage-preview.js";
import { WidgetViewport } from "./widget-viewport.js";
import type { WidgetView } from "./zoom.js";

type StageProps = {
  studio: Studio;
  corners: CornersControl;
  view: WidgetView;
  standalone?: StandaloneOutput & { preview: (items: Placement[]) => StandaloneOutput };
  onOutputSize: (size: Video | undefined) => void;
  replay: () => void;
  isolatedSource?: Source;
  canIsolate?: boolean;
  onToggleIsolate?: () => void;
};

type Picker = ReturnType<typeof useSelection>;

function pointerEvents(
  studio: Studio,
  picker: Picker,
  active: { current: number | null },
  cursorRef: { current: Point2D | null },
) {
  function contourDown(e: PointerEvent<HTMLDivElement>, pos: Point2D) {
    const shape = studio.item;
    if (multiSelect(e)) {
      if (shape?.points && !shape.closed && !picker.hitsSelected(pos))
        studio.editPath([...shape.points, pos]);
      return;
    }

    studio.select(null);
    picker.select(pos, e);
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || active.current !== null || e.button !== 0) return;

    const pos = stagePoint(e, studio.canvasSize);
    cursorRef.current = pos;

    const selected = studio.item;
    if (selected?.pointShape && !isItemHidden(selected, studio.project) && multiSelect(e)) {
      const points = pointLine(selected.target.box, selected.pointShape, pos);
      if (points.length) studio.editPath(points, false);
      return;
    }

    if (isPointEditing(studio.selection)) {
      contourDown(e, pos);
      return;
    }

    active.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    if (active.current !== e.pointerId) return;
    active.current = null;
    if (e.button !== 0) return;

    picker.select(stagePoint(e, studio.canvasSize), e);
  }

  function hover(e: PointerEvent<HTMLDivElement>) {
    if (picker.menu || (active.current !== null && active.current !== e.pointerId)) return;

    const pos = stagePoint(e, studio.canvasSize);
    cursorRef.current = pos;
    picker.preview(pos, e);
  }

  return {
    down,
    up,
    hover,
    lost(e: PointerEvent) {
      if (active.current === e.pointerId) active.current = null;
    },
  };
}

function usePointer(studio: Studio, pickItems: Placement[]) {
  const picker = useSelection(studio, pickItems);
  const selected = studio.item;
  const selectedStyle = selected ? studio.styles[selected.style] : undefined;
  const editable =
    selected && !isItemHidden(selected, studio.project) && !selected.pointShape
      ? (selected.points ??
        (selectedStyle && !isWeather(selectedStyle.kind) ? pathOf(selected) : undefined))
      : undefined;

  const cursorRef = useRef<Point2D | null>(null);
  const active = useRef<number | null>(null);
  const events = pointerEvents(studio, picker, active, cursorRef);

  return {
    editable,
    cursorRef,
    menu: picker.menu,
    ...events,
    isPressing: () => active.current !== null,
    resetPress: () => {
      active.current = null;
    },
    picker,
  };
}

export type CanvasPointer = ReturnType<typeof usePointer>;

function useStageFrame(
  { studio, standalone, onOutputSize }: StageProps,
  rendered: Placement[],
  preview?: PathPreview,
) {
  const { layout, canvasSize } = studio;
  const frame = standalone?.frame;

  const draft = useMemo(
    () => (preview ? standalone?.preview(rendered) : undefined),
    [preview, standalone, rendered],
  );

  const { width, height } = draft?.frame ?? {};
  useLayoutEffect(() => {
    onOutputSize(width && height ? { width, height } : undefined);
  }, [onOutputSize, width, height]);

  return {
    frame,
    paint: draft?.frame ?? frame,
    prepared: draft?.config ?? standalone?.config,
    viewportFrame: frame ?? canvasSize,
    auto: layout?.auto,
  };
}

function stagePointer(
  { studio, corners }: StageProps,
  editingCutout: boolean,
  pointer: CanvasPointer,
  showPath: (draft?: PathPreview) => void,
  startDrag: StartCanvasDrag,
) {
  if (!editingCutout) return pointer;
  if (studio.cutout?.draft) return { hover: undefined, up: undefined, down: undefined };

  return {
    hover: undefined,
    up: undefined,
    down: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || !e.isPrimary) return;
      if (e.metaKey || e.ctrlKey) {
        studio.showCutout(null);
        pointer.picker.select(stagePoint(e, studio.canvasSize), e);
        return;
      }

      studio.showCutout(null);
      studio.select(null);
      startDrag((onEnd) => startParentDrag(e, corners.editor, showPath, onEnd));
    },
  };
}

function useRenderedItems(studio: Studio, preview: PathPreview | undefined) {
  const { items, item: selected, cutout, canvasSize: size } = studio;
  const { hiddenScenes, hiddenSources } = studio.project;

  return useMemo(() => {
    const rendered = previewStageItems(items, selected, cutout, size, preview);
    if (!hiddenScenes?.length && !hiddenSources?.length) return rendered;

    return rendered.map((item) =>
      !item.hidden && isItemHidden(item, { hiddenScenes, hiddenSources })
        ? { ...item, hidden: true }
        : item,
    );
  }, [items, selected, cutout, size, preview, hiddenScenes, hiddenSources]);
}

function useStageInput(props: StageProps) {
  const { studio } = props;
  const { item: selected, cutout, items } = studio;
  const isoKey = props.isolatedSource ? sourceKey(props.isolatedSource) : undefined;
  const { hiddenScenes, hiddenSources } = studio.project;

  const visibleItems = useMemo(
    () => items.filter((item) => !isItemHidden(item, { hiddenScenes, hiddenSources })),
    [items, hiddenSources, hiddenScenes],
  );
  const pickItems = useMemo(
    () => (isoKey ? visibleItems.filter((i) => sourceKey(i.target) === isoKey) : visibleItems),
    [isoKey, visibleItems],
  );

  const pointer = usePointer(studio, pickItems);

  const { cancelCanvasDrag, startDrag } = useWindowDrag(selected?.id, studio.history.revision);
  const { preview, showPath, events } = useCanvasGesture(
    studio,
    pickItems,
    pointer,
    cancelCanvasDrag,
  );

  const editingCutout = Boolean(
    cutout?.editing && selected && !isItemHidden(selected, studio.project),
  );
  const handlers = stagePointer(props, editingCutout, pointer, showPath, startDrag);
  const empty = !visibleItems.some((item) => !isEmptyShape(item));

  return {
    isoKey,
    empty,
    pointer,
    preview,
    showPath,
    startDrag,
    pending: Boolean(editingCutout && cutout?.draft),
    events: stageEvents(pointer, handlers, events, editingCutout, studio.canvasSize),
  };
}

function stageEvents(
  { menu, isPressing, cursorRef, picker, lost }: CanvasPointer,
  { hover, down, up }: ReturnType<typeof stagePointer>,
  events: ReturnType<typeof useCanvasGesture>["events"],
  editingCutout: boolean,
  size: Video,
): HTMLAttributes<HTMLDivElement> {
  return {
    onLostPointerCapture: lost,
    onPointerDownCapture(e) {
      // Commit the inspector draft before a handle snapshots the shape in the bubble phase.
      const input = document.activeElement;
      if (e.isPrimary && e.button === 0 && input instanceof HTMLInputElement) {
        flushSync(() => input.blur());
      }

      if (!menu) return;
      if (e.target instanceof Element && e.target.closest("[data-popover-menu]")) return;
      e.stopPropagation();
      e.preventDefault();
      picker.dismiss();
    },
    onPointerMove: hover,
    onPointerLeave() {
      if (!isPressing() && !menu) {
        cursorRef.current = null;
        picker.leave();
      }
    },
    onPointerDown: down,
    onPointerUp: up,
    ...events,
    onContextMenu(e) {
      e.preventDefault();
      if (!down || editingCutout) return;

      const pos = stagePoint(e, size);
      cursorRef.current = pos;
      picker.context(pos, [e.clientX, e.clientY]);
    },
  };
}

function stageControls(props: StageProps, canvasBg: ReturnType<typeof useCanvasBg>) {
  return (
    <>
      <CanvasBgControl
        value={canvasBg.mode}
        imageUrl={canvasBg.imageUrl}
        onChange={canvasBg.setMode}
        onUpload={canvasBg.upload}
        onRemove={canvasBg.remove}
      />
      <IsolateControl
        layout={props.studio.layout}
        canIsolate={props.canIsolate}
        isolatedSource={props.isolatedSource}
        onToggleIsolate={props.onToggleIsolate}
      />
    </>
  );
}

export function Stage(props: StageProps) {
  const { studio } = props;
  const { layout, line, selection, canvasSize: size } = studio;
  const canvasBg = useCanvasBg();
  const { pointer, preview, showPath, startDrag, isoKey, pending, empty, events } =
    useStageInput(props);

  const rendered = useRenderedItems(studio, preview);
  const frames = useStageFrame(props, rendered, preview);
  const { frame, viewportFrame, auto } = frames;

  return (
    <WidgetViewport
      frame={viewportFrame}
      canvasSize={size}
      auto={auto}
      manual={Boolean(layout)}
      focusBox={props.isolatedSource?.box}
      leftControls={stageControls(props, canvasBg)}
      rightControls={
        <ShortcutsPopover manual={Boolean(layout)} replay={props.replay} align="right" />
      }
      view={props.view}
      topTools={
        <>
          <CanvasModeBar studio={studio} />
          {!selection && <StackNav picker={pointer.picker} />}
        </>
      }
    >
      <div
        role="application"
        aria-label="Scene canvas"
        className={s.stage}
        data-pending={pending}
        data-auto={!!auto}
        data-dragging={!!preview}
        data-line={line}
        data-empty-line={empty ? line : undefined}
        {...events}
      >
        <PathPreviewActive.Provider value={!!preview}>
          <SceneSurface
            studio={studio}
            rendered={rendered}
            frames={frames}
            canvasBg={canvasBg}
            isoKey={isoKey}
          />
        </PathPreviewActive.Provider>

        <CanvasGuides
          startDrag={startDrag}
          studio={studio}
          corners={props.corners}
          preview={preview}
          showPath={showPath}
          pointer={pointer}
          frame={frame}
        />
      </div>
    </WidgetViewport>
  );
}
