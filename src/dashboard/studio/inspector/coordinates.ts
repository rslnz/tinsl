import { lineGeometry } from "../../../shared/geometry/decoration-shape.js";
import { decorationBox, pixelBox } from "../../../shared/geometry/decoration-transform.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { orientedFrame } from "../../../shared/geometry/oriented-frame.js";
import { custom, type Placement, screen } from "../../../shared/scene/scene.js";

export type Unit = "%" | "px";
export type Axis = "x" | "y" | "width" | "height" | "diameter";

export const MAX_EXTENT = 16384;

export function shapeDimensions(item: Placement, size: Video) {
  const [x, y, width, height] = decorationBox(item, size);
  const frame = item.rotation && item.points ? orientedFrame(item, size) : undefined;
  const line = !item.curves && item.points && lineGeometry(item.points, size);
  return { x, y, width: frame?.width ?? width, height: frame?.height ?? height, line };
}

export function coordinateSpace(item: Placement, size: Video) {
  const { target } = item;
  const box = custom(target) && !target.input ? screen.box : target.box;
  const [x, y, w, h] = pixelBox(box, size);
  const width = w || size.width;
  const height = h || size.height;
  const unit: Unit = item.pixelCanvas ? "px" : "%";

  return {
    unit,
    x: coordinateAxis(unit, width, x),
    y: coordinateAxis(unit, height, y),
    width: coordinateAxis(unit, width),
    height: coordinateAxis(unit, height),
    diameter: coordinateAxis(unit, Math.min(width, height)),
  };
}

export function coordinateAxis(unit: Unit, span: number, origin = 0) {
  const scale = unit === "%" ? span / 100 : 1;
  const step = unit === "%" ? span / 1000 : 1;

  function display(pixels: number): number {
    const n = (pixels - origin) / scale;
    const precision = unit === "%" ? 100 : 1;
    return Math.round(n * precision + 1e-9) / precision;
  }

  function parse(text: string): number | undefined {
    const match = /^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*(%|px)?$/i.exec(text.trim());
    if (!match?.[1]) return;
    if (!span && match[2] === "%") return;
    const n = Number(match[1].replace(",", "."));
    const pixels = (match[2] ?? unit) === "%" ? (n * span) / 100 : Math.round(n);
    if (Number.isFinite(pixels)) return origin + pixels;
  }

  return { display, parse, unit, step };
}
