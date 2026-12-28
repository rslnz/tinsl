import assert from "node:assert/strict";
import { it } from "node:test";
import { createCutout } from "../shared/geometry/cutouts.js";
import { adaptAspect } from "../shared/geometry/oriented-frame.js";
import { rotateTo } from "../shared/geometry/transform-path.js";
import { fitWidget } from "../shared/scene/output.js";
import { aspectOf, blank, type Placement, place, screen, styleFor } from "../shared/scene/scene.js";
import { widget } from "../shared/scene/widget.js";
import { isDecorTrack, type Point2D } from "../shared/widget/schema.js";
import { isWidgetConfig } from "../shared/widget/validation.js";
import { resizeWidget } from "./resize-widget.js";

const wide = { width: 1920, height: 1080 };
const tall = { width: 1080, height: 1920 };
const frame: Placement = {
  ...place("textures", blank, screen, "frame"),
  closed: true,
  points: [
    [320, 270],
    [960, 270],
    [960, 450],
    [320, 450],
  ],
};

function close(actual: number[][] | undefined, expected: number[][] | undefined) {
  assert.ok(actual && expected);
  assert.equal(actual.length, expected.length);
  actual.forEach(([x, y], i) => {
    const point = expected[i];
    assert.ok(point && x !== undefined && y !== undefined);
    assert.ok(Math.hypot(x - (point[0] ?? NaN), y - (point[1] ?? NaN)) < 1e-8);
  });
}

it("keeps each projected texture and its independently rotated mask aligned with the editor", () => {
  const parent = { ...frame, ...rotateTo(frame, wide, 45) };
  const mask = createCutout(parent, wide, "rectangle");
  const child = rotateTo({ ...frame, points: mask.points }, { width: 960, height: 270 }, -45);
  const item = { ...parent, cutouts: [{ ...mask, ...child }] };
  const styles = { frame: styleFor("textures") };
  const exported = widget([item], styles, wide);
  assert.ok(isWidgetConfig(exported));
  const resized = resizeWidget(exported, tall.width, tall.height);
  const editor = widget(
    [{ ...item, ...adaptAspect(item, aspectOf(wide), aspectOf(tall)) }],
    styles,
    tall,
  );
  const [actual] = resized.layers;
  const [expected] = editor.layers;
  assert.ok(actual && expected && isDecorTrack(actual) && isDecorTrack(expected));
  close(actual.points, expected.points);
  close(
    actual.effects[0]?.textures?.cutouts?.[0]?.points,
    expected.effects[0]?.textures?.cutouts?.[0]?.points,
  );
  assert.deepEqual(
    actual.points?.map((p) => p[2]),
    [1, 1, 1, 1],
  );
  assert.equal(resizeWidget(exported, wide.width, wide.height), exported);
});

it("moves atmospheric masks with the clip while leaving fixed and unrotated layers alone", () => {
  const base = { ...frame, ...rotateTo(frame, wide, 45) };
  const fog = { ...base, cutouts: [createCutout(base, wide, "rectangle")] };
  const original = widget(
    [fog, { ...fog, id: "fixed", pixelCanvas: wide }, { ...frame, id: "flat" }],
    { frame: styleFor("snow") },
    wide,
  );
  const before = structuredClone(original);
  const { layers } = resizeWidget(original, tall.width, tall.height);
  const changed = layers[0];
  assert.ok(changed && !isDecorTrack(changed));

  const [a, b] = changed.clipPath ?? [];
  assert.ok(a && b);
  assert.ok(Math.abs((b[1] - a[1]) * tall.height - (b[0] - a[0]) * tall.width) < 1e-8);
  const inner = changed.clipPath?.map(
    ([x, y]): Point2D => [0.5 + (x - 0.5) * 0.4, 0.5 + (y - 0.5) * 0.4],
  );
  close(changed.cutouts?.[0]?.points, inner);
  assert.equal(layers[1], original.layers[1]);
  assert.equal(layers[2], original.layers[2]);
  assert.deepEqual(original, before);
});

it("leaves unrelated texture metadata intact through export, cropping and playback", () => {
  const item = { ...frame, ...rotateTo(frame, wide, 45) };
  const lights = styleFor("lights");
  const metadata = { cutouts: [{}] };
  Object.assign(lights.effect, { textures: metadata });

  const config = widget([item], { frame: lights }, wide);
  assert.ok(isWidgetConfig(config));
  fitWidget(config, [120, 30, 960, 540], wide);

  const [track] = resizeWidget(config, tall.width, tall.height).layers;
  assert.ok(track && isDecorTrack(track));
  assert.deepEqual(track.effects[0]?.textures, { cutouts: [{}] });
});
