import { type PointerEvent, useId, useMemo, useRef, useState } from "react";
import { cutoutFrame } from "../../../shared/geometry/cutouts.js";
import { createFeatherMeasure } from "../../../shared/geometry/feather.js";
import { H, pathOf, W } from "../../../shared/scene/scene.js";
import type { Cutout } from "../../../shared/widget/cutouts.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import { selectContour } from "../../frame-selection.js";
import {
  canCloseCutout,
  completeCutout,
  cutoutEditor,
  cutoutList,
  cutoutShape,
} from "../cutout-editor.js";
import { useCorners } from "../inspector/corner-tools.js";
import type { Studio } from "../use-studio.js";
import s from "./cutout-guide.module.css";
import { PathEditor, type PathPreview } from "./path-editor.js";
import { position, TransformBox } from "./transform-box.js";

interface Props {
  studio: Studio;
  preview?: (draft?: PathPreview) => void;
  draft?: PathPreview;
}

function canvasPoint(e: PointerEvent<HTMLButtonElement>): Point2D {
  const r = e.currentTarget.getBoundingClientRect();
  return [
    Math.round(((e.clientX - r.left) * W) / r.width),
    Math.round(((e.clientY - r.top) * H) / r.height),
  ];
}

function Draw({ studio }: { studio: Studio }) {
  const [cursor, move] = useState<Point2D>();
  const focus = studio.cutout;
  if (!focus?.draft) return null;
  const { draft } = focus;
  const path = cursor ? [...draft, cursor] : draft;
  return (
    <div className={s.layer}>
      <button
        type="button"
        className={s.draw}
        onClick={(e) => {
          if (e.detail === 0) completeCutout(studio);
        }}
        aria-label="Draw cutout"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.stopPropagation();
          const at = canvasPoint(e);
          if (!draft.some(([x, y]) => x === at[0] && y === at[1]))
            studio.showCutout({ ...focus, draft: [...draft, at] });
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          move(canvasPoint(e));
        }}
        onPointerLeave={() => move(undefined)}
      />
      <svg
        className={s.outline}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <polyline points={path.join(" ")} vectorEffect="non-scaling-stroke" />
      </svg>
      <DraftVertices draft={draft} studio={studio} />
    </div>
  );
}

function DraftVertices({ draft, studio }: { draft: Point2D[]; studio: Studio }) {
  return draft.map((p, i) => (
    <button
      key={p.join(",")}
      type="button"
      className={s.dot}
      style={position(p)}
      disabled={i !== 0 || !canCloseCutout(draft)}
      aria-label={i === 0 ? "Close cutout" : `Vertex ${i + 1}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => completeCutout(studio)}
    />
  ));
}

function Feather({
  model,
  draft,
}: {
  model: NonNullable<ReturnType<typeof cutoutEditor>>;
  draft?: PathPreview;
}) {
  const measure = useMemo(createFeatherMeasure, []);
  const { shape, editor, cut } = model;
  if (!cut.softness || cut.softness === 100) return null;
  const { width, height } = editor.canvasSize;
  const path = pathOf({ ...shape, ...draft }).map(
    ([x, y]): Point2D => [(x * width) / W, (y * height) / H],
  );
  return (
    <FeatherLine
      width={width}
      height={height}
      diameter={2 * measure(path, cut.softness)}
      outline={path.join(" ")}
    />
  );
}

function FeatherLine({
  width,
  height,
  diameter,
  outline,
}: {
  width: number;
  height: number;
  diameter: number;
  outline: string;
}) {
  const id = useId();

  return (
    <svg
      className={s.feather}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <mask
          id={id}
          maskUnits="userSpaceOnUse"
          x={-width}
          y={-height}
          width={width * 3}
          height={height * 3}
        >
          <polygon
            points={outline}
            fill="white"
            fillRule="evenodd"
            stroke="black"
            strokeLinejoin="round"
            strokeWidth={diameter}
          />
        </mask>
      </defs>
      <polygon
        points={outline}
        fill="none"
        stroke="white"
        strokeLinejoin="round"
        strokeWidth={diameter + 4}
        mask={`url(#${id})`}
      />
    </svg>
  );
}

function Editor({
  model,
  preview,
  draft,
}: Props & { model: NonNullable<ReturnType<typeof cutoutEditor>> }) {
  const { editor, shape } = model;
  const corners = useCorners(editor);
  const last = useRef(0);
  if (!preview || !shape.points) return null;
  const common = { studio: editor, points: shape.points, draft, preview };
  if (editor.selection)
    return (
      <PathEditor
        {...common}
        control={corners}
        closed
        curves={shape.curves}
        corners={shape.corners}
        rounding={shape.rounding}
        aspect={shape.aspect}
        commit={editor.editPath}
      />
    );
  return (
    <TransformBox
      {...common}
      item={shape}
      contourClick={() => false}
      select={() => {
        const now = performance.now();
        if (last.current && now - last.current < 400) editor.select(selectContour(shape.id, [0]));
        last.current = now;
      }}
    />
  );
}

export function CutoutGuide(props: Props) {
  const { studio } = props;
  if (studio.cutout?.draft) return <Draw studio={studio} />;
  const model = cutoutEditor(studio);
  if (!model) return null;
  return (
    <div className={s.layer}>
      <Feather model={model} draft={props.draft} />
      <Editor {...props} model={model} />
    </div>
  );
}

export function CutoutOutlines({ studio }: { studio: Studio }) {
  const parent = studio.item;
  if (parent?.id !== studio.cutoutOwner || !parent?.cutouts?.length) return null;
  const frame = cutoutFrame(parent, studio.canvasSize);
  const list = cutoutList(studio, parent);
  return (
    <svg
      className={s.outline}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-label="Cutouts"
    >
      {parent.cutouts.map((cut) => {
        const active = list.hovered === cut.id;
        if (cut.hidden && !active) return null;
        const shape = cutoutShape(studio, parent, frame.toWorld(cut));
        return (
          <Outline
            key={cut.id}
            cut={cut}
            active={active}
            points={pathOf(shape).join(" ")}
            list={list}
          />
        );
      })}
    </svg>
  );
}

function Outline({
  cut,
  active,
  points,
  list,
}: {
  cut: Cutout;
  active: boolean;
  points: string;
  list: ReturnType<typeof cutoutList>;
}) {
  return (
    <g data-active={active} className={s.guide}>
      <polygon points={points} vectorEffect="non-scaling-stroke" />
      {/* biome-ignore lint/a11y/useSemanticElements: HTML buttons cannot follow an SVG stroke. */}
      <g
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          list.edit(cut.id);
        }}
        aria-label={`Edit ${cut.name}`}
        onPointerEnter={() => list.show(cut.id)}
        onPointerLeave={() => list.show(null)}
        onPointerMove={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          list.edit(cut.id);
        }}
      >
        <title>{cut.name}</title>
        <polygon points={points} className={s.hit} vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  );
}
