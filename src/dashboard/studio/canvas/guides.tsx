import type { CSSProperties } from "react";
import { parallelLine, parallelPath } from "../../../shared/geometry/parallel-line.js";
import { strokePoints } from "../../../shared/geometry/picking.js";
import type { Point2D } from "../../../shared/index.js";
import {
  closedPath,
  H,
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
import { lineEdge } from "../../../shared/widget/layout.js";
import { lineOffset } from "../../../shared/widget/neon.js";
import type { StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { isPointEditing } from "../../frame-selection.js";
import { hoveredIndex } from "../use-editing.js";
import { CutoutGuide, CutoutOutlines } from "./cutout-guide.js";
import { PathEditor, type PathPreview } from "./path-editor.js";
import { PointHandle } from "./point-handle.js";
import { PickerOverlay, type useSelection } from "./selection.js";
import type { CanvasPointer, StageProps } from "./stage.js";
import s from "./stage.module.css";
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
  props,
  picker,
}: {
  props: StageProps;
  picker: ReturnType<typeof useSelection>;
}) {
  const { selected, anchor } = props;

  const current = selected?.id ?? (anchor && sourceKey(anchor));
  const active = picker.active;

  return (
    <>
      {selected && !selected.hidden && (
        <LayerGuide props={props} item={selected} src={selected.target} />
      )}
      {anchor && <LayerGuide props={props} src={anchor} />}
      {active && active.key !== current && (
        <LayerGuide props={props} item={active.item} src={active.src} hover />
      )}
    </>
  );
}

function LayerGuide({
  props,
  item,
  src,
  hover = false,
}: {
  props: StageProps;
  item?: Placement;
  src: Source;
  hover?: boolean;
}) {
  if (item?.pointShape)
    return <PointHandle item={item} point={item.pointShape} studio={props.studio} hover={hover} />;
  if (item) {
    const style = props.styles[item.style];

    if (style && !isWeather(style.kind))
      return (
        <Guide item={item} kind={style.kind} curve={strokePoints(item, style)} hover={hover} />
      );

    return <Guide item={item} kind={style?.kind ?? "lights"} hover={hover} />;
  }

  const owner =
    src.id === "path" && !src.input && src.uid
      ? props.items.find((i) => i.target.uid === src.uid)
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

export function innerBox(frame?: StandaloneFrame): CSSProperties | undefined {
  if (!frame) return;
  const [top, right, bottom, left] = frame.pads;

  if (frame.trim) {
    const { box, size } = frame.trim;
    return {
      left: `${(100 * (left - box[0])) / frame.width}%`,
      top: `${(100 * (top - box[1])) / frame.height}%`,
      width: `${(100 * size.width) / frame.width}%`,
      height: `${(100 * size.height) / frame.height}%`,
    };
  }

  return {
    top: `${(100 * top) / frame.height}%`,
    bottom: `${(100 * bottom) / frame.height}%`,
    left: `${(100 * left) / frame.width}%`,
    right: `${(100 * right) / frame.width}%`,
  };
}

function canTransform(
  editable: Point2D[] | undefined,
  item: Placement | undefined,
  contour: boolean,
) {
  if (!editable || !item) return false;
  return !(contour && editable.length === 2 && !item.curves);
}

function canMoveItem(props: StageProps, item?: Placement, frame?: StandaloneFrame) {
  return (
    !item ||
    !frame?.trim ||
    props.items.some(
      (other) =>
        !other.hidden && other.id !== item.id && (!item.contour || other.contour !== item.contour),
    )
  );
}

function zoneModel(studio: StageProps["studio"], zones: boolean) {
  const { item, style } = studio;
  if (!item || item.pointShape || !supportsZones(style)) return;
  if (zones || style.dividers?.cuts.length) return zoneEditor(studio, item, style);
}

export function CanvasGuides({
  props,
  pointer,
  frame,
  preview,
  showPath,
}: {
  props: StageProps;
  pointer: CanvasPointer;
  frame?: StandaloneFrame;
  preview?: PathPreview;
  showPath: (draft?: PathPreview) => void;
}) {
  const { cursor, picker, box, menu, editable } = pointer;
  const line = lineEdge(props.size);
  const { studio } = props;
  const { item, selection } = studio;
  const editableItem = item && !item.hidden && item.id === props.selected?.id;
  const contour = isPointEditing(selection);
  const zones = selection?.edit === "zones";
  const showTransform = canTransform(editable, item, contour);
  const canMove = canMoveItem(props, item, frame);
  if (item && item.id === props.selected?.id && studio.cutout?.editing)
    return (
      <div data-inner="" className={s.inner} style={innerBox(frame)}>
        <CutoutGuide key={studio.cutout.id} studio={studio} preview={showPath} draft={preview} />
      </div>
    );
  const model = editableItem && !contour ? zoneModel(studio, zones) : undefined;

  return (
    <>
      <div data-inner="" className={s.inner} style={innerBox(frame)}>
        <DecorationGuide studio={studio} editable={!!editableItem} preview={!!preview} />
        {showTransform && editable && item && (
          <TransformBox
            studio={studio}
            item={item}
            points={editable}
            draft={preview}
            preview={showPath}
            select={picker.select}
            contourClick={picker.contourClick}
            outset={contour || Boolean(model)}
            canMove={canMove}
          />
        )}
        {editable && contour ? (
          <PathEditor
            curves={item?.curves}
            control={props.corners}
            corners={props.selected?.corners}
            closed={!!props.selected?.closed}
            rounding={props.selected?.rounding}
            aspect={props.selected?.aspect}
            studio={studio}
            points={editable}
            draft={preview}
            preview={showPath}
            commit={props.editPath}
          />
        ) : (
          !showTransform && !zones && !line && !model && <Highlight props={props} picker={picker} />
        )}

        {model && !preview && (
          <ZoneOverlay
            model={model}
            studio={studio}
            contourClick={picker.contourClick}
            cursor={pointer.cursorRef.current}
          />
        )}
        {(!selection || menu) && !line && !preview && !box && cursor && (
          <PickerOverlay picker={picker} />
        )}
      </div>
      {line && menu && <PickerOverlay picker={picker} />}
    </>
  );
}

function DecorationGuide({
  studio,
  editable,
  preview,
}: {
  studio: StageProps["studio"];
  editable: boolean;
  preview: boolean;
}) {
  if (!editable) return null;
  if (studio.style?.kind === "neon") return <NeonGuide studio={studio} />;
  if (preview || !studio.cutoutOwner) return null;
  return <CutoutOutlines studio={studio} />;
}

function NeonGuide({ studio }: { studio: StageProps["studio"] }) {
  const index = hoveredIndex(studio.hoveredPart, "neon:");
  const { item, style } = studio;
  if (index === undefined || !item || !style?.effect.neon) return null;
  const value = style.effect.neon;
  if (index >= value.strips) return null;
  const { width, height } = studio.layout?.size ?? { width: W, height: H };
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
  const pts = pathOf(item).map(([x, y]): Point2D => [(x * width) / W, (y * height) / H]);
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
