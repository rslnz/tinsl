import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { layer } from "../scene/widget.js";
import { lineEdge, onLine } from "./layout.js";
import { isDecorTrack } from "./schema.js";
import { framedWidget, standaloneFrame } from "./standalone-frame.js";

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

it("keeps strand length and direction when Auto crops a point or its extended line", () => {
  const size = { width: 1920, height: 1080 };
  const single = { ...item, contour: item.id, pointShape: { x: 50, y: 50 } };
  const line = {
    ...item,
    contour: item.id,
    points: [
      [640, 360],
      [960, 360],
    ] as [number, number][],
    closed: false,
  };
  const project = structuredClone(styles);
  Object.assign(project.lights.effect, {
    mounting: "hanging",
    mountLength: 35,
    fringeBulbs: 7,
    fringeMix: "bulb",
    mountDirection: "up",
  });
  for (const source of [single, line]) {
    const frame = standaloneFrame(size, [source], project, false, true);
    const track = framedWidget([source], project, frame).layers[0];
    assert.ok(track && isDecorTrack(track));
    const effect = track.effects[0];
    assert.equal(effect?.mountHeight, 1080);
    assert.equal(effect?.mounting, "hanging");
    assert.equal(effect?.fringeBulbs, 7);
    assert.equal(effect?.fringeMix, "bulb");
    assert.ok(frame.pads[0] > 370 && frame.pads[2] < 60);
  }

  assert.equal(project.lights.effect.mountHeight, undefined);
});

it("retains the original height for hanging strands with a percentage length", () => {
  const mounted = structuredClone(styles);
  Object.assign(mounted.lights.effect, { mounting: "hanging", mountLength: 25 });
  const size = { width: 1280, height: 720 };
  const line = { ...item, edge: "Top" as const };
  const frame = standaloneFrame(size, [line], mounted, false, true);
  const track = framedWidget([line], mounted, frame).layers[0];
  assert.ok(track && isDecorTrack(track));
  assert.equal(track.effects[0]?.mountHeight, 720);
  assert.ok(frame.pads[2] > 175);
});
