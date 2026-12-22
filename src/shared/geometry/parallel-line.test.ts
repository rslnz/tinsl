import assert from "node:assert/strict";
import { it } from "node:test";
import type { Point2D } from "../widget/schema.js";
import { parallelLine, parallelPath } from "./parallel-line.js";

it("keeps a single seam and matching offset normals for repeated endpoints", () => {
  const corner: Point2D = [0, 0];
  const { curve, loop } = parallelPath(
    [corner, [10, 0], [10, 0], [10, 10], [0, 10], corner, corner],
    true,
  );
  assert.ok(loop);
  assert.deepEqual(parallelLine(curve, 2, loop), [
    [2, 2],
    [8, 2],
    [8, 8],
    [2, 8],
    [2, 2],
  ]);
});

it("keeps a collapsed loop open if fewer than three vertices remain", () => {
  assert.deepEqual(
    parallelPath(
      [
        [0, 0],
        [0.0001, 0],
        [5, 0],
        [0, 0],
      ],
      true,
    ),
    {
      curve: [
        [0, 0],
        [5, 0],
      ],
      loop: false,
      sourceEdges: [1],
    },
  );
});
