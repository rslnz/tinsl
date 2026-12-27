import { parallelLine, parallelPath } from "../../../shared/geometry/parallel-line.js";
import { strokePoints } from "../../../shared/geometry/picking.js";
import type { Point2D } from "../../../shared/index.js";
import {
  closedPath,
  H,
  isItemHidden,
  isWeather,
  type Kind,
  outline,
  type Placement,
  pathOf,
  type Source,
  sourceKey,
  sourceOutline,
  supportsZones,
  usesParticleInsets,
  W,
} from "../../../shared/scene/scene.js";
import { lineOffset } from "../../../shared/widget/neon.js";
import type { StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { isPointEditing } from "../../frame-selection.js";
import type { CornersControl } from "../inspector/corner-tools.js";
import { hoveredIndex } from "../use-editing.js";
import type { Studio } from "../use-studio.js";
import { canvasToPixels } from "./coords.js";
import { CutoutGuide } from "./cutout-guide.js";
import { CutoutOutlines } from "./cutout-outlines.js";
import { PathEditor, type PathPreview } from "./path-editor.js";
import { PointHandle } from "./point-handle.js";
import type { StartCanvasDrag } from "./raf-drag.js";
import { PickerOverlay, type useSelection } from "./selection.js";
import type { CanvasPointer } from "./stage.js";
import s from "./stage.module.css";
import { innerBox } from "./stage-layers.js";
import { TransformBox } from "./transform-box.js";
import { zoneEditor } from "./zone-editor.js";
import { ZoneOverlay } from "./zone-overlay.js";

function Guide({
  item,
  kind,
  hover = false,
  curve,
}: {
  item: Placement;
  kind: Kind;
  hover?: boolean;
  curve?: Point2D[];
}) {
  const path = usesParticleInsets(item, kind) ? outline(item) : pathOf(item);
  const closed = isWeather(kind) || closedPath(item);

  return <GuideShape path={path} closed={closed} hover={hover} curve={curve} />;
}

function GuideShape({
  path,
  closed,
  hover,
  source = false,
  fill = false,
  curve,
  handles = true,
}: {
  path: Point2D[];
  closed: boolean;
  hover: boolean;
  source?: boolean;
  fill?: boolean;
  curve?: Point2D[];
  handles?: boolean;
}) {
  const highlight = hover ? "hover" : source ? "source" : "selected";

  return (
    <svg
      className={s.guide}
      data-highlight={highlight}
      data-fill={fill ? "" : undefined}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        points={[...(curve ?? path), ...(closed ? path.slice(0, 1) : [])].join(" ")}
        style={{ filter: "drop-shadow(0 1px 1px #111)" }}
        vectorEffect="non-scaling-stroke"
      />
      {handles &&
        !hover &&
        !source &&
        path.length < 15 &&
        path.map(([x, y]) => (
          <circle
            key={`${x}-${y}`}
            cx={x}
            cy={y}
            r={5}
            fill="#19191c"
            stroke="#ffb775"
            strokeWidth={2}
          />
        ))}
    </svg>
  );
}

function Highlight({
  studio,
  picker,
  hoverOnly = false,
}: {
  studio: Studio;
  picker: ReturnType<typeof useSelection>;
  hoverOnly?: boolean;
}) {
  const { item: selected, anchor } = studio;
  const current = selected?.id ?? (anchor && sourceKey(anchor));
  const active = picker.active;

  return (
    <>
      {!hoverOnly && selected && !isItemHidden(selected, studio.project) && (
        <LayerGuide studio={studio} item={selected} src={selected.target} />
      )}
      {!hoverOnly && anchor && <LayerGuide studio={studio} src={anchor} />}
      {active && active.key !== current && (
        <LayerGuide studio={studio} item={active.item} src={active.src} hover />
      )}
    </>
  );
}

function LayerGuide({
  studio,
  item,
  src,
  hover = false,
}: {
  studio: Studio;
  item?: Placement;
  src: Source;
  hover?: boolean;
}) {
  if (item?.pointShape)
    return <PointHandle item={item} point={item.pointShape} studio={studio} hover={hover} />;
  if (item) {
    const style = studio.styles[item.style];
    return (
      <Guide
        item={item}
        kind={style?.kind ?? "lights"}
        curve={style && !isWeather(style.kind) ? strokePoints(item, style) : undefined}
        hover={hover}
      />
    );
  }

  const owner =
    src.id === "path" && !src.input && src.uid
      ? studio.items.find((i) => i.target.uid === src.uid)
      : undefined;
  const points = owner?.points;

  return (
    <GuideShape
      path={points ?? sourceOutline(src)}
      closed={points ? !!owner?.closed : true}
      source
      fill={!points && src.id !== "screen"}
      handles={false}
      hover={hover}
    />
  );
}

function canTransform(
  editable: Point2D[] | undefined,
  item: Placement | undefined,
  contour: boolean,
) {
  if (!editable || !item) return false;
  return !(contour && editable.length === 2 && !item.curves);
}

function zoneModel(studio: Studio, zones: boolean) {
  const { item, style } = studio;
  if (!item || item.pointShape || !supportsZones(style)) return;
  if (zones || style.dividers?.cuts.length) return zoneEditor(studio, item, style);
}

export function CanvasGuides({
  startDrag,
  studio,
  corners,
  pointer,
  frame,
  preview,
  showPath,
}: {
  startDrag: StartCanvasDrag;
  studio: Studio;
  corners: CornersControl;
  pointer: CanvasPointer;
  frame?: StandaloneFrame;
  preview?: PathPreview;
  showPath: (draft?: PathPreview) => void;
}) {
  const { picker, menu, editable } = pointer;
  const { item, selection, line } = studio;
  const editableItem = Boolean(item && !isItemHidden(item, studio.project));
  const contour = isPointEditing(selection);
  const zones = selection?.edit === "zones";
  const showTransform = canTransform(editable, item, contour);

  if (editableItem && studio.cutout?.editing)
    return (
      <div data-inner="" className={s.inner} style={innerBox(frame)}>
        <CutoutGuide
          startDrag={startDrag}
          key={studio.cutout.id}
          studio={studio}
          preview={showPath}
          draft={preview}
          onDeepPick={(pos, e) => {
            studio.showCutout(null);
            picker.select(pos, e);
          }}
        />
      </div>
    );

  const model = editableItem && !contour ? zoneModel(studio, zones) : undefined;
  const fullHighlight = !showTransform && !zones && !line && !model && !(editable && contour);

  return (
    <>
      <div data-inner="" className={s.inner} style={innerBox(frame)}>
        <DecorationGuide
          startDrag={startDrag}
          studio={studio}
          editable={editableItem}
          preview={!!preview}
          showPath={showPath}
        />
        {showTransform && editable && item && (
          <TransformBox
            key={`transform-${item.id}`}
            editor={corners.editor}
            item={item}
            points={editable}
            draft={preview}
            preview={showPath}
            select={picker.select}
            outset={contour || Boolean(model)}
          />
        )}
        {editable && contour && item && (
          <PathEditor
            key={`path-${item.id}`}
            item={item}
            control={corners}
            points={editable}
            draft={preview}
            preview={showPath}
            commit={studio.editPath}
          />
        )}
        {!line && !preview && (
          <Highlight studio={studio} picker={picker} hoverOnly={!fullHighlight} />
        )}

        {model && !preview && (
          <ZoneOverlay
            key={`zones-${item?.id}`}
            model={model}
            studio={studio}
            contourClick={picker.contourClick}
            cursorRef={pointer.cursorRef}
          />
        )}
        {menu && !line && !preview && <PickerOverlay picker={picker} />}
      </div>
      {line && menu && <PickerOverlay picker={picker} />}
    </>
  );
}

function DecorationGuide({
  startDrag,
  studio,
  editable,
  preview,
  showPath,
}: {
  startDrag: StartCanvasDrag;
  studio: Studio;
  editable: boolean;
  preview: boolean;
  showPath: (draft?: PathPreview) => void;
}) {
  if (!editable) return null;
  if (studio.style?.kind === "neon") return <NeonGuide studio={studio} />;
  if (preview) return null;
  return <CutoutOutlines startDrag={startDrag} studio={studio} preview={showPath} />;
}

function NeonGuide({ studio }: { studio: Studio }) {
  const index = hoveredIndex(studio.hoveredPart, "neon:");
  const { item, style } = studio;
  if (index === undefined || !item || !style?.effect.neon) return null;

  const value = style.effect.neon;
  if (index >= value.strips) return null;

  const { width, height } = studio.canvasSize;
  const guide = neonGuidePath(item, lineOffset(value, index), width, height);
  if (!guide) return null;

  const { left, top, d } = guide;
  return (
    <>
      <svg
        aria-hidden="true"
        className={s.guide}
        style={{ overflow: "visible" }}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
      >
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path
            d={d}
            stroke="#111"
            strokeWidth={3}
            strokeDasharray="4 6"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={d}
            stroke="#fff"
            strokeWidth={1.5}
            strokeDasharray="4 6"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      </svg>
      <span aria-hidden="true" className={s.lineBadge} style={{ left, top }}>
        {index + 1}
      </span>
    </>
  );
}

function neonGuidePath(item: Placement, amount: number, width: number, height: number) {
  const closed = closedPath(item);
  const pts = canvasToPixels(pathOf(item), { width, height });
  const { curve, loop } = parallelPath(pts, closed);
  const points = parallelLine(curve, amount, loop);

  const i = Math.floor((points.length - 1) * 0.84);
  const a = points[i],
    b = points[i + 1];
  if (!a || !b) return null;

  const left = `${(50 * (a[0] + b[0])) / width}%`,
    top = `${(50 * (a[1] + b[1])) / height}%`;
  const d = `M${points.join(" L")}${loop ? " Z" : ""}`;

  return { left, top, d };
}
