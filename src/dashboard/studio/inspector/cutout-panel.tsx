import { useState } from "react";
import { decorationName, H, W } from "../../../shared/scene/scene.js";
import { selectContour } from "../../frame-selection.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconChevronLeft, IconEye, IconEyeOff } from "../../ui/icons.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import { useSheet } from "../../ui/use-sheet.js";
import { canCloseCutout, completeCutout, cutoutEditor } from "../cutout-editor.js";
import s from "../studio.module.css";
import type { Studio } from "../use-studio.js";
import { PointsPanel } from "./contour-panel.js";
import { ContourTransform } from "./contour-tools.js";
import { useCorners } from "./corner-tools.js";
import css from "./inspector.module.css";
import { TransformInput } from "./transform-input.js";

function Drawing({ studio }: { studio: Studio }) {
  const [x, setX] = useState(Math.round(studio.canvasSize.width / 2));
  const [y, setY] = useState(Math.round(studio.canvasSize.height / 2));
  const focus = studio.cutout;
  if (!focus?.draft) return null;
  const { draft } = focus;
  const { width, height } = studio.canvasSize;
  const next: [number, number] = [(x * W) / width, (y * H) / height];
  return (
    <Card title="Custom cutout">
      <p>Click to add points. Click the first point or press Enter to close.</p>
      <div className={css.cutoutPair}>
        <TransformInput label="X" min={0} max={width} value={x} update={setX} />
        <TransformInput label="Y" min={0} max={height} value={y} update={setY} />
      </div>
      <Button
        disabled={draft.some((p) => p[0] === next[0] && p[1] === next[1])}
        onClick={() => studio.showCutout({ ...focus, draft: [...draft, next] })}
      >
        Add point
      </Button>
      <Button
        disabled={!draft.length}
        onClick={() => studio.showCutout({ ...focus, draft: draft.slice(0, -1) })}
      >
        Remove last point
      </Button>
      <Button
        disabled={!canCloseCutout(draft)}
        variant="primary"
        onClick={() => completeCutout(studio)}
      >
        Finish cutout ({draft.length})
      </Button>
    </Card>
  );
}

function Edit({ model }: { model: NonNullable<ReturnType<typeof cutoutEditor>> }) {
  const { editor, shape, cut, save } = model;
  const corners = useCorners(editor);
  const points = !!editor.selection;
  return (
    <>
      <Card
        title={cut.name}
        actions={
          <IconButton
            quiet
            title={cut.hidden ? "Show cutout" : "Hide cutout"}
            onClick={() => save({ ...cut, hidden: !cut.hidden })}
          >
            {cut.hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
          </IconButton>
        }
      >
        <ScrubBar
          label="Softness"
          value={cut.softness}
          min={0}
          max={100}
          unit="%"
          onChange={(softness) => save({ ...cut, softness }, false)}
          onCommit={(softness) => save({ ...cut, softness })}
        />
        <Button onClick={() => editor.select(points ? null : selectContour(shape.id, [0]))}>
          {points ? "Transform" : "Edit points"}
        </Button>
      </Card>
      <ContourTransform item={shape} size={editor.canvasSize} studio={editor} />
      {points && <PointsPanel studio={editor} corners={corners} />}
    </>
  );
}

export function CutoutPanel({ studio }: { studio: Studio }) {
  const model = cutoutEditor(studio);
  const compact = useSheet();
  return (
    <aside className={s.right} aria-label="Cutout inspector" data-view-scroll="inspector">
      <div className={css.heading} data-compact={compact}>
        <h2>
          <button type="button" className={css.returnLink} onClick={() => studio.showCutout(null)}>
            <IconChevronLeft size={16} />
            <span>{studio.item ? decorationName(studio.item, studio.project) : "Back"}</span>
          </button>
        </h2>
      </div>
      <div className={s.inspector}>
        {model ? <Edit model={model} /> : <Drawing studio={studio} />}
      </div>
    </aside>
  );
}
