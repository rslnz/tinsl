import assert from "node:assert/strict";
import { it } from "node:test";
import type { Box, Source } from "../../../shared/scene/scene.js";
import { canAlign, framePosition } from "./frame-position.js";
import { itemKey } from "./scenes.js";

const frame: Box = [179, 431, 1296, 334];
const transform = { alignment: 5, positionX: 36, positionY: -110 };
const rows = [22, 23].map((sceneItemId) => ({
  sceneItemId,
  sourceName: "Image",
  sourceUuid: "image",
}));
const target: Source = {
  id: itemKey(rows[1] ?? {}),
  name: "Image",
  input: "Image",
  z: 2,
  box: [236, 476, 1182, 212],
};
const scene = { key: "main", name: "Scene", sources: [target] };
const match = { rows, sceneItemId: 24, row: { sceneItemTransform: transform } };

it("realigns a displaced frame on return even when its source has not moved", () => {
  const aligned = framePosition(transform, frame);
  assert.deepEqual(aligned, { positionX: 179, positionY: 431 });
  assert.equal(framePosition(aligned, frame), undefined);
});

it("preserves a manual offset during continuous movement", () => {
  assert.deepEqual(
    framePosition({ positionX: 196, positionY: 454 }, [229, 481, 1296, 334], frame),
    {
      positionX: 246,
      positionY: 504,
    },
  );
});

it("requires the exact scene item even if the input appears twice", () => {
  assert.ok(canAlign(scene, target, match));
  assert.ok(!canAlign(scene, target, { ...match, rows: rows.slice(0, 1) }));
});

it("does not reset a locked or independently transformed frame", () => {
  assert.ok(!canAlign(scene, target, { ...match, row: { ...match.row, sceneItemLocked: true } }));
  assert.ok(
    !canAlign(scene, target, {
      ...match,
      row: { sceneItemTransform: { ...transform, rotation: 90 } },
    }),
  );
});
