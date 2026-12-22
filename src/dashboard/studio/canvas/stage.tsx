import { type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { remapCurves } from "../../../shared/geometry/bezier.js";
import { remapCorners } from "../../../shared/geometry/corners.js";
import { rebaseCutouts } from "../../../shared/geometry/cutouts.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { pointLine } from "../../../shared/geometry/point-shape.js";
import type { Point2D } from "../../../shared/index.js";
import {
  bounds,
  closedPath,
  H,
  isEmptyShape,
  isWeather,
  type Placement,
  type Project,
  pathOf,
  type Source,
  sourceKey,
  W,
} from "../../../shared/scene/scene.js";
import type { WidgetLayout } from "../../../shared/widget/layout.js";
import { lineEdge } from "../../../shared/widget/layout.js";
import { type StandaloneFrame, standaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { isPointEditing, multiSelect } from "../../frame-selection.js";
import { Button } from "../../ui/button.js";
import { IconFocus } from "../../ui/icons.js";
import { cutoutEditor } from "../cutout-editor.js";
import type { CornersControl } from "../inspector/corner-tools.js";
import { useScenes } from "../scene-context.js";
import { useCanvasGesture } from "./gesture.js";
import { CanvasGuides, innerBox } from "./guides.js";
import type { PathPreview } from "./path-editor.js";
import { Layers } from "./player.js";
import { StackNav, useSelection } from "./selection.js";
import { SceneLayer } from "./sources.js";
import bg from "./sources.module.css";
import s from "./stage.module.css";

import { WidgetViewport } from "./widget-viewport.js";
import type { WidgetView } from "./zoom.js";

function Preview({ project, scene, size }: { project: Project; scene: number; size?: Video }) {
  const { scenes } = useScenes();
  const items = useMemo(() => project.items.filter((p) => p.scene === scene), [scene, project]);

  return (
    <div className={s.preview} aria-hidden="true">
      <div className={bg.scene}>
        {scenes[scene]?.sources.map((src) => (
          <SceneLayer src={src} scene={scene} key={src.id} />
        ))}
        <Layers items={items} styles={project.styles} size={size} />
      </div>
    </div>
  );
}

export type StageProps = {
  onOutputSize: (size: Video | undefined) => void;
  studio: import("../use-studio.js").Studio;
  corners: CornersControl;
  view?: WidgetView;
  replay: () => void;
  compare?: (active: boolean) => void;
  isolatedSource?: Source;
  canIsolate?: boolean;
  onToggleIsolate?: () => void;
  editPath: (points: Point2D[], closed?: boolean) => void;
  scene: number;
  comparison?: Project;
  size?: Video;
  layout?: WidgetLayout;
  crop?: boolean;
  items: Placement[];
  styles: Project["styles"];
  selected?: Placement;
  anchor?: Source;
  onSelect: (id: string) => void;
  onPick: (src: Source) => void;
  cancel: () => void;
};

function point(e: React.MouseEvent<HTMLElement>): Point2D {
  const inner = e.currentTarget.querySelector("[data-inner]") ?? e.currentTarget;
  const r = inner.getBoundingClientRect();

  return [
    e.currentTarget.dataset.line === "Left"
      ? 0
      : Math.max(0, Math.min(W, Math.round(((e.clientX - r.left) * W) / r.width))),
    e.currentTarget.dataset.line === "Top"
      ? 0
      : Math.max(0, Math.min(H, Math.round(((e.clientY - r.top) * H) / r.height))),
  ];
}

function overflowClip(frame: StandaloneFrame) {
  const [top, right, bottom, left] = frame.pads;
  const l = (100 * left) / frame.width;
  const t = (100 * top) / frame.height;
  const r = 100 - (100 * right) / frame.width;
  const b = 100 - (100 * bottom) / frame.height;

  return {
    clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}% ${t}%, ${r}% ${t}%, ${r}% ${b}%, ${l}% ${b}%, ${l}% ${t}%)`,
  };
}

function OverflowOverlay({
  paint,
  auto,
  crop,
}: {
  paint?: StandaloneFrame;
  auto?: boolean;
  crop?: boolean;
}) {
  if (!paint || auto || crop || !paint.pads.some(Boolean)) return null;

  return (
    <>
      <div className={s.overflowHatch} style={overflowClip(paint)}>
        <div className={s.overflowStripes} style={innerBox(paint)} />
      </div>
      <div className={s.overflowShade} style={innerBox(paint)} />
    </>
  );
}

function area(from: Point2D, to: Point2D): Source {
  return { id: "area", name: "Custom area", box: bounds([from, to]), z: 10 };
}

type Picker = ReturnType<typeof useSelection>;

function pointerEvents(
  props: StageProps,
  picker: Picker,
  start: Point2D | null,
  active: { current: number | null },
  drag: (p: Point2D | null) => void,
  move: (p: Point2D | null) => void,
  cursorRef: { current: Point2D | null },
) {
  const { menu, open } = picker;

  function contourDown(e: PointerEvent<HTMLDivElement>, pos: Point2D) {
    const shape = props.selected;
    if (multiSelect(e)) {
      if (shape?.points && !shape.closed && !picker.hitsSelected(pos))
        props.editPath([...shape.points, pos]);
      return;
    }

    props.studio.select(null);
    picker.select(pos, e);
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (menu) {
      open(false);
      return;
    }

    if (!e.isPrimary || active.current !== null || e.button !== 0) return;

    const pos = point(e);
    move(pos);

    const selected = props.selected;
    if (selected?.pointShape && !selected.hidden && multiSelect(e)) {
      const points = pointLine(selected.target.box, selected.pointShape, pos);
      if (points.length) props.editPath(points, false);
      return;
    }

    if (isPointEditing(props.studio.selection)) {
      contourDown(e, pos);
      return;
    }

    active.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag(pos);
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    if (active.current !== e.pointerId) return;
    active.current = null;
    if (!start || e.button !== 0) return;

    const pos = point(e);
    drag(null);
    picker.select(pos, e);
  }

  function hover(e: PointerEvent<HTMLDivElement>) {
    if (menu || (active.current !== null && active.current !== e.pointerId)) return;

    const pos = point(e);
    const entered = cursorRef.current === null;
    cursorRef.current = pos;

    picker.preview(pos, e);

    if (start || entered) move(pos);
  }

  return {
    down,
    up,
    hover,
    lost(e: PointerEvent) {
      if (active.current === e.pointerId) {
        active.current = null;
        drag(null);
      }
    },
  };
}

function usePointer(props: StageProps) {
  const picker = useSelection(props);
  const selectedStyle = props.selected ? props.styles[props.selected.style] : undefined;
  const editable =
    !props.selected?.hidden && !props.selected?.pointShape && props.selected
      ? (props.selected.points ??
        (selectedStyle && !isWeather(selectedStyle.kind) ? pathOf(props.selected) : undefined))
      : undefined;

  const cursorRef = useRef<Point2D | null>(null);
  const [cursor, setCursor] = useState<Point2D | null>(null);
  const [start, drag] = useState<Point2D | null>(null);

  const move = (next: Point2D | null) => {
    cursorRef.current = next;
    setCursor(next);
  };

  const { menu } = picker;

  const box = start && cursor ? area(start, cursor) : null;

  const active = useRef<number | null>(null);
  const events = pointerEvents(props, picker, start, active, drag, move, cursorRef);

  return {
    editable,
    cursor,
    cursorRef,
    menu,
    ...events,

    drag,
    start,
    move,
    picker,
    box,
  };
}

export type CanvasPointer = ReturnType<typeof usePointer>;

// Keep pointer coordinates in the original frame while the dragged path expands beyond it.
function previewBounds(base?: StandaloneFrame, next?: StandaloneFrame) {
  if (!base || !next || base === next) return;
  const dx = base.trim && next.trim ? next.trim.box[0] - base.trim.box[0] : 0;
  const dy = base.trim && next.trim ? next.trim.box[1] - base.trim.box[1] : 0;
  const left = dx + base.pads[3] - next.pads[3];
  const top = dy + base.pads[0] - next.pads[0];

  return {
    left: `${(100 * left) / base.width}%`,
    top: `${(100 * top) / base.height}%`,
    width: `${(100 * next.width) / base.width}%`,
    height: `${(100 * next.height) / base.height}%`,
  };
}

function applyPreview(
  items: Placement[],
  selected: Placement | undefined,
  preview: ReturnType<typeof useCanvasGesture>["preview"],
) {
  if (!preview) return items;
  return items.map((item) => {
    const editing =
      item.id === selected?.id || (!!item.contour && item.contour === selected?.contour);
    const beforePoints = item.points ?? (editing ? pathOf(item) : undefined);
    if (!editing || !beforePoints) return item;
    const wasClosed = item.points ? !!item.closed : closedPath(item);
    return {
      ...item,
      ...preview,
      curves:
        preview.curves ??
        remapCurves(
          item.curves,
          beforePoints,
          preview.points,
          wasClosed,
          preview.closed !== wasClosed,
        ),
      corners: remapCorners(item.corners, beforePoints, preview.points, {
        closed: wasClosed,
        rounding: item.rounding,
        seam: preview.closed !== wasClosed,
      }),
    };
  });
}

function previewItems(props: StageProps, draft?: PathPreview) {
  if (!props.studio.cutout?.editing) {
    const items = applyPreview(props.items, props.selected, draft);
    if (!draft || !isPointEditing(props.studio.selection)) return items;
    return items.map((next, i) => {
      const before = props.items[i];
      return before && next !== before
        ? rebaseCutouts(before, next, props.studio.canvasSize)
        : next;
    });
  }

  if (!draft) return props.items;
  const model = cutoutEditor(props.studio);
  if (!model) return props.items;
  const next = model.convert(draft);
  return props.items.map((item) =>
    item.id !== props.selected?.id
      ? item
      : {
          ...item,
          cutouts: item.cutouts?.map((c) => (c.id === next.id ? next : c)),
        },
  );
}

function StageLayers({
  size,
  sources,
  scene,
  rendered,
  styles,
  paint,
  isoKey,
}: {
  sources: Source[];
  scene: number;
  size?: Video;
  rendered: Placement[];
  styles: Project["styles"];
  paint?: StandaloneFrame;
  isoKey?: string;
}) {
  return (
    <>
      {sources.map((src) => {
        const dimmed = isoKey !== undefined && sourceKey(src) !== isoKey;
        return (
          <div key={src.id} className={dimmed ? s.dimmed : undefined}>
            <SceneLayer src={src} scene={scene} />
          </div>
        );
      })}
      {isoKey ? (
        <>
          <div className={s.dimmed}>
            <Layers
              items={rendered.filter((i) => sourceKey(i.target) !== isoKey)}
              styles={styles}
              frame={paint}
              size={size}
            />
          </div>
          <Layers
            items={rendered.filter((i) => sourceKey(i.target) === isoKey)}
            styles={styles}
            frame={paint}
            size={size}
          />
        </>
      ) : (
        <Layers items={rendered} styles={styles} frame={paint} size={size} />
      )}
    </>
  );
}

function IsolateControl({
  layout,
  canIsolate,
  isolatedSource,
  onToggleIsolate,
}: Pick<StageProps, "layout" | "canIsolate" | "isolatedSource" | "onToggleIsolate">) {
  if (layout || !canIsolate || !onToggleIsolate) return null;

  return (
    <Button
      quiet
      variant={isolatedSource ? "selected" : "neutral"}
      aria-pressed={Boolean(isolatedSource)}
      aria-label={isolatedSource ? "Exit isolate" : "Isolate"}
      title={isolatedSource ? "Show full scene" : "Isolate selected source"}
      onClick={onToggleIsolate}
    >
      <IconFocus size={14} />
      <span>{isolatedSource ? "Exit isolate" : "Isolate"}</span>
    </Button>
  );
}

function useStageFrame(
  props: StageProps,
  rendered: Placement[],
  preview: ReturnType<typeof useCanvasGesture>["preview"],
) {
  const { layout, size, items, styles, crop, onOutputSize } = props;
  const auto = layout?.auto;

  const frame = useMemo(
    () => (layout && size ? standaloneFrame(size, items, styles, crop, auto) : undefined),
    [layout, size, items, styles, crop, auto],
  );
  const paint =
    preview && !crop && layout && size
      ? standaloneFrame(size, rendered, styles, false, auto)
      : frame;
  const viewportFrame = frame ?? (size ? { width: size.width, height: size.height } : undefined);
  const width = paint?.width;
  const height = paint?.height;

  useLayoutEffect(() => {
    onOutputSize(width && height ? { width, height } : undefined);
  }, [onOutputSize, width, height]);

  return { frame, paint, viewportFrame, auto };
}

export function Stage(props: StageProps) {
  const { scenes } = useScenes();
  const { scene, items, styles, size } = props;

  const isoKey = props.isolatedSource ? sourceKey(props.isolatedSource) : undefined;
  const pickItems = isoKey ? items.filter((i) => sourceKey(i.target) === isoKey) : items;
  const pointer = usePointer(isoKey ? { ...props, items: pickItems } : props);
  const { menu, start, move, picker } = pointer;
  const { hover, down, up } = props.studio.cutout?.editing ? {} : pointer;

  const { preview, showPath, events } = useCanvasGesture(props, pointer);

  const line = lineEdge(props.layout ? size : undefined);
  const rendered = previewItems(props, preview);
  const { frame, paint, viewportFrame, auto } = useStageFrame(props, rendered, preview);
  const sources = scenes[scene]?.sources ?? [];

  const content = props.comparison ? (
    <Preview project={props.comparison} scene={scene} size={size} />
  ) : (
    <div
      role="application"
      aria-label="Scene canvas"
      className={s.stage}
      data-pending={!!props.studio.cutout?.draft}
      onLostPointerCapture={pointer.lost}
      data-auto={!!auto}
      data-dragging={!!preview}
      data-line={line}
      data-empty-line={items.some((item) => !item.hidden && !isEmptyShape(item)) ? undefined : line}
      onPointerMove={hover}
      onPointerLeave={() => {
        if (!start && !menu) {
          move(null);
          picker.leave();
        }
      }}
      onPointerDown={down}
      onPointerUp={up}
      {...events}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!down) return;

        const pos = point(e);
        move(pos);
        picker.context(pos, [e.clientX, e.clientY]);
      }}
    >
      <div
        className={bg.scene}
        data-anchored={paint ? "true" : undefined}
        style={previewBounds(frame, paint)}
      >
        {paint && <div className={s.checkerAnchor} style={innerBox(paint)} />}
        <OverflowOverlay paint={paint} auto={auto} crop={props.crop} />
        <StageLayers
          size={size}
          sources={sources}
          scene={scene}
          rendered={rendered}
          styles={styles}
          paint={paint}
          isoKey={isoKey}
        />
      </div>

      <CanvasGuides
        preview={preview}
        showPath={showPath}
        props={props}
        pointer={pointer}
        frame={frame}
      />
    </div>
  );

  const tools = !props.studio.selection ? <StackNav picker={picker} /> : null;

  if (viewportFrame && size && props.view)
    return (
      <WidgetViewport
        frame={viewportFrame}
        canvasSize={size}
        auto={auto}
        manual={Boolean(props.layout)}
        compare={props.compare}
        focusBox={props.isolatedSource?.box}
        extraControls={<IsolateControl {...props} />}
        view={props.view}
        tools={tools}
        replay={props.replay}
      >
        {content}
      </WidgetViewport>
    );

  return (
    <div className={s.workspace}>
      <div className={s.viewport}>{content}</div>
      <div className={s.under}>{tools}</div>
    </div>
  );
}
