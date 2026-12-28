import { lineGeometry } from "../../../shared/geometry/decoration-shape.js";
import { decorationBox, transformBox } from "../../../shared/geometry/decoration-transform.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { orientedFrame } from "../../../shared/geometry/oriented-frame.js";
import type { Placement } from "../../../shared/scene/scene.js";
import s from "./panels.module.css";
import { FieldLink, RotationField, TransformInput } from "./transform-input.js";

interface Props {
  size: Video;
  item: Placement;
  change: (delta: Partial<Placement>, record?: boolean) => void;
}

const MAX_EXTENT = 16384;

function dimensionMax(width: number, height: number, linked: boolean) {
  if (!linked) return { width: MAX_EXTENT, height: MAX_EXTENT };
  const max = Math.min(MAX_EXTENT / (width || 1), MAX_EXTENT / (height || 1));
  return {
    width: Math.min(MAX_EXTENT, width * max) || 1,
    height: Math.min(MAX_EXTENT, height * max) || 1,
  };
}

export function TransformFields({ item, size, change }: Props) {
  const [x, y, boxWidth, boxHeight] = decorationBox(item, size);
  const frame = item.rotation && item.points ? orientedFrame(item, size) : undefined;
  const width = frame?.width ?? boxWidth,
    height = frame?.height ?? boxHeight;
  const line = !item.curves && item.points && lineGeometry(item.points, size);

  function field(
    label: "X" | "Y" | "Width" | "Height" | "Diameter" | "Length",
    value: number,
    min: number,
    max: number,
  ) {
    function update(next: number, record: boolean) {
      if (label === "Length") {
        if (line) change({ points: line.resize(next) }, record);
      } else change(transformBox(item, size, label, next), record);
    }

    return (
      <TransformInput
        label={label}
        value={value}
        min={min}
        max={Math.max(min, Math.round(max))}
        update={update}
      />
    );
  }

  function dimensions() {
    if (line) {
      // The extent limit applies to each projection, not the diagonal.
      const maxLength = (line.length * MAX_EXTENT) / Math.max(width, height);
      return <div className={s.lineLength}>{field("Length", line.length, 1, maxLength)}</div>;
    }

    if (item.target.shape === "round") return field("Diameter", width, 1, MAX_EXTENT);
    const linked = !!item.lockRatio;
    const max = dimensionMax(width, height, linked);

    return (
      <>
        {field("Width", width, 1, max.width)}
        <FieldLink
          linked={linked}
          label="Lock aspect ratio"
          unlinkLabel="Unlock aspect ratio"
          disabled={!width || !height}
          onChange={(lockRatio) => change({ lockRatio })}
        />
        {field("Height", height, 1, max.height)}
      </>
    );
  }

  return (
    <>
      <div className={line || item.target.shape === "round" ? s.grid : s.transformGrid}>
        {field("X", x, -MAX_EXTENT, MAX_EXTENT)}
        {field("Y", y, -MAX_EXTENT, MAX_EXTENT)}
        {dimensions()}
      </div>
      {line && (
        <RotationField
          value={line.angle}
          update={(angle, record) => change({ points: line.turn(angle) }, record)}
        />
      )}
    </>
  );
}
