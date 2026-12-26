import { type PointerEvent, useId, useMemo, useState } from "react";
import { createFeatherMeasure } from "../../../shared/geometry/feather.js";
import { H, pathOf, W } from "../../../shared/scene/scene.js";
import type { Point2D } from "../../../shared/widget/schema.js";
import type { CutoutControls } from "../cutout-editor.js";
import { canCloseCutout, completeCutout, cutoutEditor } from "../cutout-editor.js";
import { useCorners } from "../inspector/corner-tools.js";
import { canvasToPixels, clientToCanvas, position } from "./coords.js";
import s from "./cutout-guide.module.css";
import { CutoutOutlines } from "./cutout-outlines.js";
import { PathEditor, type PathPreview } from "./path-editor.js";
import type { StartCanvasDrag } from "./raf-drag.js";
import { useContourToggle } from "./selection.js";
import { TransformBox } from "./transform-box.js";

interface Props {
  startDrag: StartCanvasDrag;
  studio: CutoutControls;
  preview?: (draft?: PathPreview) => void;
  draft?: PathPreview;
  onDeepPick?: (pos: Point2D, e: PointerEvent) => void;
}

function canvasPoint(e: PointerEvent<HTMLButtonElement>): Point2D {
  const [x, y] = clientToCanvas(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
  return [Math.round(x), Math.round(y)];
}

function Draw({ studio }: { studio: CutoutControls }) {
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

function DraftVertices({ draft, studio }: { draft: Point2D[]; studio: CutoutControls }) {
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
  const path = canvasToPixels(pathOf({ ...shape, ...draft }), editor.canvasSize);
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
  onDeepPick,
}: Props & { model: NonNullable<ReturnType<typeof cutoutEditor>> }) {
  const { editor, shape } = model;
  const corners = useCorners(editor);
  const contour = Boolean(editor.vertices);
  const toggleContour = useContourToggle(() => editor.selectVertices(contour ? undefined : [0]));
  if (!preview || !shape.points) return null;
  const common = { item: shape, points: shape.points, draft, preview };

  function togglePoints(pos: Point2D, e: PointerEvent) {
    if (e.metaKey || e.ctrlKey) {
      toggleContour(e, undefined);
      onDeepPick?.(pos, e);
      return;
    }

    toggleContour(e, shape.id);
  }

  return (
    <>
      <TransformBox editor={editor} {...common} outset={contour} select={togglePoints} />
      {contour && (
        <PathEditor {...common} control={corners} commit={(points) => editor.setPoints(points)} />
      )}
    </>
  );
}

export function CutoutGuide(props: Props) {
  const { studio, preview } = props;
  if (studio.cutout?.draft) return <Draw studio={studio} />;
  const model = cutoutEditor(studio);
  if (!model) return null;
  return (
    <div className={s.layer}>
      <CutoutOutlines
        startDrag={props.startDrag}
        studio={studio}
        excludeId={model.cut.id}
        preview={preview}
      />
      <Feather model={model} draft={props.draft} />
      <Editor {...props} model={model} />
    </div>
  );
}
