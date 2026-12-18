import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { layer } from "../scene/widget.js";
import { lineEdge, onLine } from "./layout.js";
import { isDecorTrack } from "./schema.js";
import { standaloneFrame } from "./standalone-frame.js";

const item = place("lights", blank, screen, "lights");
const styles = { lights: styleFor("lights") };

it("fits a single open run around a one-pixel horizontal line", () => {
  const size = { width: 640, height: 1 };
  const line = onLine(item, size);
  const track = layer(line, styles.lights);
  assert.ok(isDecorTrack(track));
  assert.equal(track.closed, false);
  assert.deepEqual(track.points, [
    [0, 0, 1],
    [1, 0, 1],
  ]);

  const { pads, width, height } = standaloneFrame(size, [line], styles);
  assert.ok(pads.every((n) => n > 0));
  assert.equal(width - pads[1] - pads[3], 640);
  assert.equal(height - pads[0] - pads[2], 1);
});

it("restores the frame when a vertical line is expanded", () => {
  const size = { width: 1, height: 640 };
  assert.equal(lineEdge(size), "Left");
  assert.equal(onLine(item, size).offset, 0);
  assert.equal(onLine(item, { width: 360, height: 640 }).edge, "Around");
  assert.equal(item.offset, 24);
});

it("adjusts the output to the visible decoration size", () => {
  const size = { width: 800, height: 450 };
  const large = structuredClone(styles);
  large.lights.effect.size = 100;
  const frame = standaloneFrame(size, [item], styles);
  assert.ok(standaloneFrame(size, [item], large).height > frame.height);
  assert.deepEqual(standaloneFrame(size, [{ ...item, hidden: true }], large), {
    ...size,
    pads: [0, 0, 0, 0],
  });
});
