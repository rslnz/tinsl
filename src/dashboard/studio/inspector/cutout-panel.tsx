import { useState } from "react";
import { rotateTo } from "../../../shared/geometry/transform-path.js";
import { H, W } from "../../../shared/scene/scene.js";
import { Button } from "../../ui/button.js";
import { ScrubBar } from "../../ui/scrub-bar.js";
import type { CutoutControls } from "../cutout-editor.js";
import { canCloseCutout, completeCutout, cutoutEditor } from "../cutout-editor.js";
import { PointsPanel } from "./contour-panel.js";
import { useCorners } from "./corner-tools.js";
import s from "./panels.module.css";
import { TransformFields } from "./transform-fields.js";
import { RotationField, TransformInput } from "./transform-input.js";

function Drawing({ studio }: { studio: CutoutControls }) {
  const [x, setX] = useState(Math.round(studio.canvasSize.width / 2));
  const [y, setY] = useState(Math.round(studio.canvasSize.height / 2));
  const focus = studio.cutout;
  if (!focus?.draft) return null;
  const { draft } = focus;
  const { width, height } = studio.canvasSize;
  const next: [number, number] = [(x * W) / width, (y * H) / height];
  return (
    <>
      <p>Click to add points. Click the first point or press Enter to close.</p>
      <div className={s.grid}>
        <TransformInput
          axis="x"
          label="X"
          min={0}
          max={width}
          value={x}
          update={setX}
          resetLocal={setX}
        />
        <TransformInput
          axis="y"
          label="Y"
          min={0}
          max={height}
          value={y}
          update={setY}
          resetLocal={setY}
        />
      </div>
      <div className={s.grid}>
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
          Remove last
        </Button>
      </div>
      <div className={s.grid}>
        <Button quiet onClick={() => studio.showCutout(null)}>
          Cancel
        </Button>
        <Button
          disabled={!canCloseCutout(draft)}
          variant="primary"
          onClick={() => completeCutout(studio)}
        >
          Finish ({draft.length})
        </Button>
      </div>
    </>
  );
}

function Edit({
  studio,
  model,
}: {
  studio: CutoutControls;
  model: NonNullable<ReturnType<typeof cutoutEditor>>;
}) {
  const { editor, shape, cut, save } = model;
  const angle = editor.previewRotation ?? shape.rotation ?? 0;
  const focus = studio.cutout;
  const editingPoints = Boolean(focus?.vertices);

  return (
    <>
      <ScrubBar
        label="Softness"
        value={cut.softness}
        min={0}
        max={100}
        unit="%"
        onChange={(softness) => save({ ...cut, softness }, false)}
        onCommit={(softness) => save({ ...cut, softness })}
      />
      <TransformFields item={shape} size={editor.canvasSize} change={editor.patch} />
      <RotationField
        value={angle}
        update={(degrees, commit) =>
          editor.patch(rotateTo(shape, editor.canvasSize, degrees), commit)
        }
      />
      {focus && (
        <Button
          variant={editingPoints ? "selected" : "neutral"}
          onClick={() => studio.showCutout({ ...focus, vertices: editingPoints ? undefined : [0] })}
        >
          {editingPoints ? "Done editing points" : "Edit points"}
        </Button>
      )}
    </>
  );
}

export function CutoutPointsCard({ studio }: { studio: CutoutControls }) {
  const model = cutoutEditor(studio);
  if (!model?.editor.vertices) return null;
  return (
    <CutoutPoints
      key={model.cut.id}
      model={model}
      onClose={() => studio.cutout && studio.showCutout({ ...studio.cutout, vertices: undefined })}
    />
  );
}

function CutoutPoints({
  model,
  onClose,
}: {
  model: NonNullable<ReturnType<typeof cutoutEditor>>;
  onClose: () => void;
}) {
  const corners = useCorners(model.editor);
  return (
    <PointsPanel
      corners={corners}
      title="Cutout points"
      preferenceKey="cutout-points"
      autoOpen
      onClose={onClose}
    />
  );
}

export function CutoutEditorFields({ studio }: { studio: CutoutControls }) {
  const model = cutoutEditor(studio);
  if (model) return <Edit key={model.cut.id} studio={studio} model={model} />;
  if (studio.cutout?.draft) return <Drawing studio={studio} />;
  return null;
}
