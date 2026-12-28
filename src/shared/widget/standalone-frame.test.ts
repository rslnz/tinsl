import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, screen, styleFor } from "../scene/scene.js";
import { exportItems, layer } from "../scene/widget.js";
import { clipsLayout, initialLayout, lineEdge, onLine } from "./layout.js";
import { isDecorTrack } from "./schema.js";
import { framedWidget, prepareStandalone, standaloneFrame } from "./standalone-frame.js";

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

it("shares the same ordered visible layers and sizing for the preview and exported widget", () => {
  const size = { width: 1280, height: 720 };
  const base = initialLayout(size);
  const lower = { ...item, id: "below", level: 0, offset: 65 };
  const items = [
    item,
    { ...item, id: "hidden", hidden: true },
    lower,
    { ...item, style: "", id: "empty" },
  ];

  const before = structuredClone({ items, styles });

  for (const layout of [base, { ...base, auto: true }, { ...base, crop: false }]) {
    const output = prepareStandalone(layout)(items, styles);
    const frame = standaloneFrame(size, items, styles, clipsLayout(layout), layout.auto);
    assert.deepEqual(output.frame, frame);
    assert.deepEqual(output.config, framedWidget(exportItems(items), styles, frame));
    assert.deepEqual(
      output.config.layers.map(({ id }) => id),
      ["below", "lights"],
    );
  }

  assert.deepEqual({ items, styles }, before);
});

it("reuses only unchanged fixed layers and shrinks margins when the largest one changes", () => {
  const size = { width: 1280, height: 720 };
  const prepare = prepareStandalone({ ...initialLayout(size), crop: false });
  const large = styleFor("lights");
  large.effect.size = 100;
  const second = { ...item, id: "second", style: "large" };
  const items = [item, second];

  const first = prepare(items, { ...styles, large });
  const next = prepare(items, { ...styles, large: styles.lights });

  assert.equal(first.config.layers[0], next.config.layers[0]);
  assert.notEqual(first.config.layers[1], next.config.layers[1]);
  assert.ok(next.frame.height < first.frame.height);
  assert.deepEqual(next.frame, standaloneFrame(size, items, { ...styles, large: styles.lights }));

  const moved = prepare([{ ...item, offset: 150 }], styles);
  assert.notEqual(moved.config.layers[0], next.config.layers[0]);
  assert.deepEqual(moved.frame, standaloneFrame(size, [{ ...item, offset: 150 }], styles));
});

it("exports only pixel-sized layers with the unpadded reference frame", () => {
  const size = { width: 1920, height: 1080 };
  const fixed = { ...item, id: "fixed", pixelCanvas: size, offset: 0 };
  const output = prepareStandalone({ ...initialLayout(size), crop: false })([fixed, item], styles);
  assert.ok(output.frame.width > size.width);
  assert.deepEqual(
    output.config.layers.map((layer) => layer.pixelFrame),
    [size, undefined],
  );
});

it("uses the trimmed coordinate frame for an automatic pixel mask", () => {
  const size = { width: 1280, height: 720 };
  const fog = {
    ...place("snow", blank, screen, "fog"),
    pixelCanvas: size,
    points: [
      [80, 40],
      [560, 40],
      [560, 280],
      [80, 280],
    ] as [number, number][],
    closed: true,
  };
  const output = prepareStandalone({ ...initialLayout(size), auto: true })([fog], {
    fog: styleFor("snow"),
  });
  const layer = output.config.layers[0];
  assert.ok(layer && !isDecorTrack(layer));
  assert.deepEqual(layer.pixelFrame, { width: 480, height: 240 });
  assert.deepEqual(layer.clipPath?.[0], [0, 0]);
  assert.deepEqual(fog.pixelCanvas, size);
});

it("takes atmosphere geometry only from the placement, not from style extensions", () => {
  const style = styleFor("snow");
  style.weather.pixelFrame = { width: 0, height: 0 };
  style.weather.rotationFrame = { center: [0.5, 0.5], angle: 45, aspect: 1 };
  const fog = layer(place("snow", blank, screen, "fog"), style);
  assert.equal(fog.pixelFrame, undefined);
  assert.equal(fog.rotationFrame, undefined);
});
