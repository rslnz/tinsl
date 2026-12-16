import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { aspectOf } from "../widget/contour.js";
import { standaloneFrame } from "../widget/standalone-frame.js";
import { ellipse } from "./bezier.js";
import { circleBox } from "./decoration-shape.js";
import { decorationBox } from "./decoration-transform.js";
import { rotateShape } from "./transform-path.js";

const base = place("lights", blank, screen, "a");
const styles = { [base.style]: styleFor("lights") };

it("preserves circle dimensions and output padding through repeated rotations", () => {
  const size = { width: 480, height: 720 };
  const circle = ellipse(circleBox(size));
  const item = { ...base, ...circle, aspect: aspectOf(size) };
  const frame = (auto: boolean) => standaloneFrame(size, [item], styles, false, auto);
  const fixed = frame(false),
    auto = frame(true);
  for (let step = 0; step < 90; step++) {
    Object.assign(item, rotateShape(item.points, item.curves, size, 1, 1, true));
    const [x, y, w, h] = decorationBox(item, size);
    assert.ok(Math.hypot(x, y - 120, w - 480, h - 480) < 1e-7);
    assert.deepEqual(frame(false), fixed);
    assert.deepEqual(frame(true), auto);
  }

  assert.ok(Math.abs((item.points[0]?.[0] ?? 0) - 1280) < 1e-6);
});

it("still swaps the physical axes of an elongated ellipse", () => {
  const size = { width: 1280, height: 720 };
  const oval = ellipse([440, 260, 400, 200]);
  const rotated = rotateShape(oval.points, oval.curves, size, 90, 1, true);
  assert.deepEqual(
    decorationBox({ ...base, ...oval, ...rotated }, size).map(Math.round),
    [540, 160, 200, 400],
  );
});
