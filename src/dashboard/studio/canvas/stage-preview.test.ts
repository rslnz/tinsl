import assert from "node:assert/strict";
import { it } from "node:test";
import { createCutout, cutoutFrame, cutoutMasks } from "../../../shared/geometry/cutouts.js";
import { H, pathOf, place, screen, W } from "../../../shared/scene/scene.js";
import { cutoutShape } from "../cutout-editor.js";
import { remapContour } from "./path-history.js";
import { previewStageItems } from "./stage-preview.js";

it("moves cutouts with the parent transform but keeps them fixed for vertex edits", () => {
  const size = { width: W, height: H };
  const parent = place("snow", 0, screen, "snow");
  parent.points = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  parent.closed = true;
  parent.cutouts = [createCutout(parent, size, "rectangle")];

  const points = parent.points.map(([x, y]): [number, number] => [x / 2, y]);

  function preview(editingVertices: boolean) {
    const draft = { points, closed: true, editingVertices };
    const [item] = previewStageItems([parent], parent, null, size, draft);
    assert.ok(item);
    return cutoutMasks(item, size)[0]?.points[0];
  }

  assert.deepEqual(preview(false), [0.15, 0.3]);
  assert.deepEqual(preview(true), [0.3, 0.3]);
});

it("keeps the cutout mask and guide aligned while dragging an inserted vertex", () => {
  const size = { width: W, height: H };
  const parent = place("snow", 0, screen, "snow");
  const cut = { ...createCutout(parent, size, "rectangle"), corners: { 1: 100 } };
  parent.cutouts = [cut];
  const focus = { owner: parent.id, id: cut.id, editing: true };

  const world = cutoutFrame(parent, size).toWorld(cut);
  const shape = cutoutShape(size, parent, world);
  const points = world.points.slice();
  points.splice(1, 0, [W / 2, H / 5]);

  const draft = remapContour(shape, world.points, points, true, true);
  const [preview] = previewStageItems([parent], parent, focus, size, draft);
  assert.ok(preview);

  const guide = pathOf({ ...shape, ...draft });
  assert.deepEqual(guide, pathOf({ ...shape, points, corners: { 1: 50, 2: 100 } }));

  const [mask] = cutoutMasks(preview, size);
  assert.deepEqual(
    mask?.points,
    guide.map(([x, y]) => [x / W, y / H]),
  );
});
