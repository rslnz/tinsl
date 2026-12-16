import { useMemo } from "react";
import { lineGeometry } from "../../../shared/geometry/decoration-shape.js";
import { decorationBox, transformBox } from "../../../shared/geometry/decoration-transform.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { dimensionLimits, orientedFrame } from "../../../shared/geometry/oriented-frame.js";
import type { Placement } from "../../../shared/scene/scene.js";
import s from "./panels.module.css";
import { FieldLink, RotationField, TransformInput } from "./transform-input.js";

interface Props {
  size: Video;
  item: Placement;
  contain?: boolean;
  change: (delta: Partial<Placement>, record?: boolean) => void;
}

function dimensionMax(
  size: Video,
  boxWidth: number,
  boxHeight: number,
  width: number,
  height: number,
  limits: { width: number; height: number },
  linked: boolean,
  contain: boolean,
) {
  if (!contain) return { width: size.width * 2, height: size.height * 2 };
  const max = linked ? Math.min(size.width / boxWidth, size.height / boxHeight) : Infinity;
  return {
    width: Math.min(limits.width, width * max) || 1,
    height: Math.min(limits.height, height * max) || 1,
  };
}

export function TransformFields({ item, size, contain = true, change }: Props) {
  const [x, y, boxWidth, boxHeight] = decorationBox(item, size);
  const frame = item.rotation && item.points ? orientedFrame(item, size) : undefined;
  const width = frame?.width ?? boxWidth,
    height = frame?.height ?? boxHeight;
  const limits = useMemo(() => dimensionLimits(item, size), [item, size]);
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
      } else change(transformBox(item, size, label, next, contain), record);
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
    if (line)
      return <div className={s.lineLength}>{field("Length", line.length, 1, line.max)}</div>;
    if (item.target.shape === "round")
      return field(
        "Diameter",
        width,
        1,
        contain ? Math.min(size.width, size.height) : Math.max(size.width, size.height) * 3,
      );
    const linked = !!item.lockRatio;
    const max = dimensionMax(size, boxWidth, boxHeight, width, height, limits, linked, contain);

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
        {field(
          "X",
          x,
          contain ? 0 : -Math.round(size.width / 2),
          contain ? size.width - boxWidth : Math.round(size.width * 1.5 - boxWidth),
        )}
        {field(
          "Y",
          y,
          contain ? 0 : -Math.round(size.height / 2),
          contain ? size.height - boxHeight : Math.round(size.height * 1.5 - boxHeight),
        )}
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
