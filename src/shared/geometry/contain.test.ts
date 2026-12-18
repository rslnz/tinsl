import assert from "node:assert/strict";
import { it } from "node:test";
import {
  H,
  insetRange,
  type Placement,
  place,
  placementBox,
  placementInsets,
  type Source,
  screen,
  styleFor,
  W,
} from "../scene/scene.js";
import { layer } from "../scene/widget.js";
import { standaloneFrame } from "../widget/standalone-frame.js";
import { containProject, containProjectItems, contourLimits } from "./contain.js";

const size = { width: 1920, height: 1080 };
const styles = { lights: styleFor("lights"), ice: styleFor("icicles") };

function frame(source: Source, scene = 0): Placement {
  const [x, y, w, h] = source.box;
  return {
    ...place("lights", scene, source, "lights"),
    points: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    contour: "frame",
    closed: true,
    contain: true,
  };
}

function icicles(item: Placement): Placement {
  return { ...item, id: "ice", style: "ice" };
}

it("uses one transform for all effects sharing a canvas contour", () => {
  const item = frame(screen);
  const result = containProject({ items: [item, icicles(item)], styles }, size);
  const [a, b] = result.items;
  assert.ok(a && b && a.points);
  assert.deepEqual(a.points, b.points);
  assert.notDeepEqual(a.points, item.points);
  assert.deepEqual(standaloneFrame(size, result.items, styles).pads, [0, 0, 0, 0]);
  assert.equal(containProject(result, size), result);
});

it("fits linked curves to the source independently of other scenes and sources", () => {
  const camera: Source = { ...screen, id: "cam", box: [100, 50, W / 2, H / 2] };
  const item = frame(camera);
  item.curves = { 0: { outgoing: [40, 12] } };
  const otherScene = { ...frame(camera, 1), id: "other", contain: false };
  const otherSource = { ...frame(screen), id: "screen", contain: false };
  const result = containProjectItems(
    { items: [item, icicles(item), otherScene, otherSource], styles },
    size,
  );
  const [a, b] = result.items;
  assert.ok(a && b);
  assert.deepEqual(a.points, b.points);
  assert.deepEqual(a.curves, b.curves);
  assert.notDeepEqual(a.curves, item.curves);
  assert.ok(contourLimits(a, result, size, camera.box).fits({}));
  assert.equal(result.items[2], otherScene);
  assert.equal(result.items[3], otherSource);
  assert.equal(containProjectItems(result, size), result);
});

it("moves hidden layers with the shape without reserving space for them", () => {
  const item = frame(screen);
  const alone = containProject({ items: [item], styles }, size);
  const result = containProject(
    { items: [{ ...icicles(item), hidden: true }, item], styles },
    size,
  );
  for (const layer of result.items) assert.deepEqual(layer.points, alone.items[0]?.points);
});

it("does not refit a different scene unless a shared style was edited", () => {
  const original = frame(screen);
  const other = { ...frame(screen, 1), id: "other" };
  const before = { items: [original, other], styles };
  const edit = { ...before, items: [{ ...original, offset: 10 }, other] };
  const placed = containProjectItems(edit, size, before);
  assert.equal(placed.items[1], other);

  const restyled = { ...before, styles: { ...styles, lights: styles.ice } };
  assert.notEqual(containProjectItems(restyled, size, before).items[1], other);
});

it("restores a shared path when an older project fitted its layers separately", () => {
  const item = frame(screen);
  const before = containProject({ items: [item, icicles(item)], styles }, size);
  const [fitted] = before.items;
  assert.ok(fitted);
  const old = { items: [fitted, icicles(item)], styles };
  assert.deepEqual(containProject(old, size).items[1]?.points, fitted.points);
});

it("checks the whole contour when a user moves or rotates one effect", () => {
  const item = frame(screen);
  item.points = [
    [100, 600],
    [1100, 600],
  ];
  item.closed = false;
  const candidate: Placement["points"] = [
    [100, 680],
    [1100, 680],
  ];
  assert.ok(contourLimits(item, { items: [item], styles }, size).fits({ points: candidate }));
  const limits = contourLimits(item, { items: [item, icicles(item)], styles }, size);
  assert.ok(!limits.fits({ points: candidate }));
  const patch = limits.rotate(20);
  assert.ok(limits.fits(patch));
  assert.notEqual(patch.rotation, 0);
});

it("restores signed particle insets when source containment is turned off", () => {
  const snow = {
    ...place("snow", 0, { ...screen, id: "camera" }, "snow"),
    offset: -14,
    insets: { Top: 9, Left: -2 },
    contain: true,
  };
  const project = { items: [snow], styles: { snow: styleFor("snow") } };
  assert.equal(containProjectItems(project, size), project);
  assert.deepEqual(insetRange(snow), { min: 0, max: 80, value: 0 });
  assert.deepEqual(placementInsets(snow), { Left: 0, Right: 0, Top: 9, Bottom: 0 });
  assert.deepEqual(placementBox(snow), [0, 9, W, H - 9]);
  const free = { ...snow, contain: false };
  assert.deepEqual(insetRange(free), { min: -40, max: 80, value: -14 });
  assert.deepEqual(placementBox(free), [-2, 9, W + 16, H + 5]);
});

it("uses insets for old two-point particle edges and preserves polygon clipping", () => {
  const item = place("snow", 0, screen, "snow");
  item.points = [
    [40, 40],
    [50, 70],
  ];
  const snow = styleFor("snow");
  const edge = layer(item, snow);
  assert.ok("clipPath" in edge);
  assert.deepEqual(edge.clipPath?.[0], [0, 0]);
  item.points.push([60, 30]);
  const triangle = layer(item, snow);
  assert.ok("clipPath" in triangle);
  assert.deepEqual(triangle.clipPath?.[0], [40 / W, 40 / H]);
});
