import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blank,
  changePlacement,
  H,
  type Placement,
  place,
  screen,
  styleFor,
  W,
} from "../scene/scene.js";
import { isSceneProject } from "../scene/validation.js";
import { layer } from "../scene/widget.js";
import { framedWidget, standaloneFrame } from "../widget/standalone-frame.js";
import {
  createCutout,
  cutoutFrame,
  cutoutMasks,
  cutoutName,
  rebaseCutouts,
  removeCutoutVertices,
} from "./cutouts.js";
import { rotateTo } from "./transform-path.js";

const size = { width: 1920, height: 1080 };
const frame: Placement = {
  ...place("textures", blank, screen, "first", "shared"),
  points: [
    [240, 180],
    [1040, 180],
    [1040, 540],
    [240, 540],
  ],
  closed: true,
  contour: "frame",
};
const style = styleFor("textures");
const styles = { shared: style };

test("two placements sharing a texture keep independent masks", () => {
  const other = { ...frame, id: "second", contour: "second" };
  const items = changePlacement([frame, other], frame, {
    cutouts: [createCutout(frame, size, "circle")],
  });
  const effects = items
    .map((p) => layer(p, style, size))
    .map((track) => ("effects" in track ? track.effects[0]?.textures : undefined));
  assert.equal(effects[0]?.cutouts?.length, 1);
  assert.equal(effects[1]?.cutouts, undefined);
  assert.equal(style.effect.textures?.cutouts, undefined);
  assert.ok(isSceneProject(JSON.parse(JSON.stringify({ items, styles }))));
});

test("the local frame scales, rotates and translates the mask with the parent", () => {
  const cut = createCutout(frame, size, "rectangle");
  const resized: Placement = {
    ...frame,
    points: [
      [360, 240],
      [920, 240],
      [920, 480],
      [360, 480],
    ],
  };
  const rotated = { ...resized, ...rotateTo(resized, size, 90) };
  const [x, y] = cutoutFrame(rotated, size).toWorld(cut).points[0] ?? [];
  assert.ok(x && y);
  assert.ok(Math.abs(x - 688) < 1e-6 && Math.abs(y - 248) < 1e-6);
});

test("vertex edits preserve the world position and ellipse handles", () => {
  const before = { ...frame, cutouts: [createCutout(frame, size, "circle")] };
  const after = rebaseCutouts(
    before,
    {
      ...before,
      points: [
        [120, 80],
        [1040, 180],
        [1040, 540],
        [240, 540],
      ],
    },
    size,
  );
  const outline = (p: Placement) =>
    cutoutMasks(p, size)[0]?.points.map(([x, y]) => [Math.round(x * W), Math.round(y * H)]);
  assert.deepEqual(outline(after), outline(before));
});

test("auto trim remaps cutout coordinates and excludes hidden masks", () => {
  const cut = createCutout(frame, size, "rectangle");
  const item = { ...frame, cutouts: [cut, { ...cut, id: "hidden", hidden: true }] };
  const auto = standaloneFrame(size, [item], styles, false, true);
  const [track] = framedWidget([item], styles, auto).layers;
  assert.ok(track && "effects" in track);
  const masks = track.effects[0]?.textures?.cutouts;
  assert.equal(masks?.length, 1);
  const [x, y] = masks?.[0]?.points[0] ?? [];
  assert.ok(x && y && Math.abs(x - 0.3) < 1e-6 && Math.abs(y - 0.3) < 1e-6);
});

test("rejects duplicate identities and incomplete cutouts", () => {
  const cut = createCutout(frame, size, "rectangle");
  const valid = (cutouts: unknown[]) => isSceneProject({ items: [{ ...frame, cutouts }], styles });
  assert.ok(!valid([cut, cut]));
  assert.ok(!valid([{ ...cut, points: cut.points.slice(0, 2) }]));
});

test("deleting several cutout vertices remaps corner and curve indices together", () => {
  const cut = createCutout(frame, size, "custom", [
    [0, 0],
    [50, 0],
    [100, 50],
    [100, 100],
    [50, 100],
    [0, 50],
  ]);
  cut.curves = { 1: { outgoing: [1, 1] }, 5: { outgoing: [2, 2] } };
  cut.corners = { 2: 40, 3: 30 };
  const result = removeCutoutVertices(cut, [1, 3]);
  assert.ok(result);
  assert.equal(result.index, 1);
  assert.deepEqual(result.cut.corners, { 1: 40 });
  assert.deepEqual(Object.keys(result.cut.curves ?? {}), ["3"]);
  assert.equal(removeCutoutVertices(result.cut, [0, 1]), undefined);
});

test("scrubbing rotation on a rotated parent restores an asymmetric cutout", () => {
  const parent = { ...frame, ...rotateTo(frame, size, 120) };
  const local = cutoutFrame(parent, size);
  const cut = createCutout(parent, size, "custom", [
    [300, 160],
    [830, 220],
    [540, 530],
  ]);
  cut.rotation = 100;
  const world = local.toWorld(cut);
  assert.equal(world.rotation, -140);
  const shape = { ...parent, ...world, closed: true };
  const rotated = local.toLocal({ ...world, ...rotateTo(shape, size, 45) });
  const restored = rotateTo({ ...parent, ...local.toWorld(rotated) }, size, -140);
  for (const [i, [x, y]] of world.points.entries()) {
    const p = restored.points[i];
    assert.ok(p && Math.hypot(p[0] - x, p[1] - y) < 1e-6);
  }
});

test("unframed preview uses the OBS video aspect for a rotated cutout parent", () => {
  const video = { width: 1080, height: 1920 };
  const item = {
    ...frame,
    ...rotateTo(frame, video, 30),
    cutouts: [createCutout(frame, video, "circle")],
  };
  const preview = framedWidget([item], styles, undefined, video);
  assert.deepEqual(preview.layers[0], layer(item, style, video));
  assert.notDeepEqual(preview.layers[0], layer(item, style));
});

test("cutout names reserve space for numbered copies", () => {
  const stem = "x".repeat(40);
  const name = `${stem}123456789`;
  const item = createCutout(frame, size, "circle");
  const first = cutoutName([], name);
  assert.equal(first, name.slice(0, 48));
  const second = cutoutName([{ ...item, name: first }], name);
  assert.equal(second, `${stem} copy`);
  assert.equal(
    cutoutName(
      [
        { ...item, name: first },
        { ...item, name: second },
      ],
      name,
    ),
    `${stem} copy 2`,
  );
});

test("skips masks on a collapsed parent without dropping the saved cutout", () => {
  const cut = createCutout(frame, size, "rectangle");
  const item: Placement = {
    ...frame,
    points: [
      [0, 0],
      [100, 0],
      [200, 0],
    ],
    cutouts: [cut],
  };
  assert.deepEqual(cutoutMasks(item, size), []);
  assert.equal(rebaseCutouts(item, { ...frame, cutouts: [cut] }, size).cutouts?.[0], cut);
});
