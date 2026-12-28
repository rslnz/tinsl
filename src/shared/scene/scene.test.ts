import assert from "node:assert/strict";
import { it } from "node:test";
import {
  changeInset,
  defaultTarget,
  type Edge,
  H,
  hiddenSourceScene,
  insetRange,
  isItemHidden,
  pathOf,
  place,
  placementBox,
  placementInsets,
  screen,
  setSceneHidden,
  setSourceHidden,
  sourceOutline,
  styleFor,
  W,
} from "./scene.js";
import { isSceneProject } from "./validation.js";
import { exportItems, layer } from "./widget.js";

function overrides(edge: Edge, round = false) {
  const style = styleFor("lights");
  style.effect.segmentOverrides = { 1: { size: 39 } };

  const item = place("lights", 1, round ? { ...screen, shape: "round" } : screen, "test");
  const track = layer({ ...item, edge }, style);

  assert.ok(!("type" in track));
  return track.effects?.[0]?.segmentOverrides;
}

it("maps a side override to its own edge only", () => {
  assert.deepEqual(overrides("Top"), {});
  assert.deepEqual(overrides("Right"), { 0: { size: 39 } });
});

it("applies a round side override to its entire arc", () => {
  const local = overrides("Around", true);

  assert.ok(local);

  assert.deepEqual(
    Object.keys(local).map(Number),
    Array.from({ length: 12 }, (_, i) => i + 12),
  );
});

it("uses the same asymmetric bounds for a frame and a single edge", () => {
  const item = {
    ...place("lights", 1, { ...screen, id: "camera" }, "a"),
    insets: { Top: 7, Right: 15, Bottom: -3, Left: 20 },
  };

  assert.deepEqual(placementBox(item), [20, 7, 1245, 716]);

  assert.deepEqual(pathOf({ ...item, edge: "Bottom" }), [
    [20, 723],
    [1265, 723],
  ]);
});

it("limits whole-scene insets to zero even without containment", () => {
  const item = { ...place("snow", 1, screen, "a"), offset: -7, insets: { Top: -12, Left: 4 } };
  assert.deepEqual(placementInsets(item), { Top: 0, Right: 0, Bottom: 0, Left: 4 });
  assert.deepEqual(placementBox(item), [4, 0, 1276, 720]);
});

it("keeps a small target open when an inset style moves to it", () => {
  const item = place("lights", 1, { ...screen, box: [0, 0, 16, 12] }, "b");
  item.insets = { Top: 65, Right: 30, Bottom: 55, Left: 50 };

  assert.deepEqual(placementBox(item), [6, 4, 4, 4]);
});

it("exports visible decorations in layer order and isolates custom areas", () => {
  const a = { ...screen, id: "area", uid: "first" };
  const first = place("lights", 1, a, "lights");
  const second = place("cap", 1, { ...a, uid: "second" }, "cap");
  const items = [first, second, { ...first, hidden: true }, { ...first, id: "snow", level: 0 }];

  assert.deepEqual(
    exportItems(items, a).map((i) => i.id),
    ["snow", "lights"],
  );

  assert.deepEqual(
    exportItems(items).map((i) => i.id),
    ["snow", "lights", "cap"],
  );
});

it("keeps individual sides independent until reset", () => {
  const item = place("lights", 1, screen, "d");
  item.insets = changeInset(item, "Left", 9);
  item.offset = 30;

  assert.deepEqual(placementInsets(item), { Top: 30, Right: 30, Bottom: 30, Left: 9 });
  item.insets = changeInset(item, "Left");

  assert.equal(placementInsets(item).Left, 30);
  assert.equal(item.insets, undefined);
});

it("matches the original input across scenes even if its item ID changes", () => {
  const camera = { ...screen, id: "camera-1", input: "Webcam" };
  const item = place("lights", 1, camera, "lights");

  assert.equal(defaultTarget(item, [{ ...camera, id: "camera-2" }]), "camera-2");
});

it("does not silently expand a missing or ambiguous source to the whole scene", () => {
  const camera = { ...screen, id: "camera-1", input: "Webcam" };
  const item = place("lights", 1, camera, "lights");

  assert.equal(defaultTarget(item, []), "");
  assert.equal(defaultTarget(item, [camera, { ...camera, id: "camera-2" }]), "");
});

it("selects the full scene independently of decoration insets", () => {
  const lights = place("lights", 1, screen, "lights");

  assert.deepEqual(sourceOutline(screen), [
    [0, 0],
    [1280, 0],
    [1280, 720],
    [0, 720],
  ]);

  assert.deepEqual(pathOf(lights)[0], [24, 24]);
});

it("accepts a saved scene with local settings", () => {
  const style = styleFor("lights");
  style.effect.segmentOverrides = { 1: { colors: ["#778899"] } };

  assert.ok(isSceneProject({ items: [place("lights", 1, screen, "a")], styles: { a: style } }));
});

it("rejects a placement whose style is missing", () => {
  assert.equal(isSceneProject({ items: [place("lights", 1, screen, "a")], styles: {} }), false);
});

it("accepts an empty shape placeholder with a contour and omits it from export", () => {
  const empty = { ...place("lights", 1, screen, "a", ""), contour: "c1" };
  assert.ok(isSceneProject({ items: [empty], styles: {} }));
  assert.deepEqual(exportItems([empty]), []);
});

it("rejects a broken path instead of passing it to the canvas", () => {
  const item = place("lights", 1, screen, "a");

  assert.equal(
    isSceneProject({
      items: [{ ...item, points: [[1, null]] }],
      styles: { a: styleFor("lights") },
    }),
    false,
  );
});

it("rejects non-string flake shapes in particle settings", () => {
  const style = styleFor("snow");
  const weather = { ...style.weather, flakeShapes: [null] };
  assert.equal(
    isSceneProject({
      items: [place("snow", 1, screen, "a")],
      styles: { a: { ...style, weather } },
    }),
    false,
  );
});

it("tracks scene and source visibility flags without leaving empty arrays", () => {
  const item = place("lights", 1, { ...screen, id: "cam:main" }, "a");
  const base = { items: [item], styles: { a: styleFor("lights") } };

  const byScene = setSceneHidden(setSceneHidden(base, 1, true), 1, true);
  assert.deepEqual(byScene.hiddenScenes, [1]);
  assert.equal(isItemHidden(item, byScene), true);
  assert.equal(setSceneHidden(byScene, 1, false).hiddenScenes, undefined);

  const bySource = setSourceHidden(base, 1, item.target, true);
  assert.deepEqual(bySource.hiddenSources, ["1:cam:main"]);
  assert.equal(isItemHidden(item, bySource), true);
  assert.equal(setSourceHidden(bySource, 1, item.target, false).hiddenSources, undefined);

  assert.equal(hiddenSourceScene("1:cam:main"), 1);
  assert.equal(hiddenSourceScene("-1:screen"), undefined);
  assert.equal(hiddenSourceScene("bad"), undefined);
});

it("validates every style key without filtering out unusual own properties", () => {
  const style = styleFor("lights");
  const project = (key: string) => ({
    items: [place("lights", 1, screen, "a", key)],
    styles: { [key]: style },
  });
  assert.ok(isSceneProject(project("prototype")));
  assert.ok(!isSceneProject(project("__proto__")));
  assert.ok(!isSceneProject(project("toString")));
});

it("checks handles inside the saved rotation base as records", () => {
  const item = place("lights", 1, screen, "a");
  const base = {
    points: [
      [0, 0],
      [1, 1],
    ],
    angle: 5,
  };

  const project = (handle: unknown) => ({
    items: [{ ...item, rotationBase: { ...base, curves: { 0: handle } } }],
    styles: { a: styleFor("lights") },
  });

  assert.ok(isSceneProject(project({ incoming: [1, 2], extra: "setting" })));
  assert.ok(!isSceneProject(project([])));
  assert.ok(!isSceneProject(project({ incoming: [1, 2, 3] })));
});

it("requires strictly ordered section cuts across a closed contour seam", () => {
  const project = (cuts: number[]) => ({
    items: [place("lights", 1, screen, "a")],
    styles: { a: { ...styleFor("lights"), dividers: { closed: true, cuts } } },
  });
  assert.ok(isSceneProject(project([0.8, 0.1, 0.4])));
  assert.ok(!isSceneProject(project([0.8, 0.1, 0.8])));
  assert.ok(!isSceneProject(project([0.8, NaN])));
});

it("allows signed particle insets on OBS sources and clamps entire-scene insets to 0", () => {
  const camera = {
    ...place("snow", 0, { ...screen, id: "camera" }, "snow"),
    offset: -14,
    insets: { Top: 9, Left: -2 },
  };
  assert.deepEqual(insetRange(camera), { min: -40, max: 80, value: -14 });
  assert.deepEqual(placementBox(camera), [-2, 9, W + 16, H + 5]);

  const wholeScene = { ...camera, target: screen };
  assert.deepEqual(insetRange(wholeScene), { min: 0, max: 80, value: 0 });
});

it("uses insets for a source and preserves polygon clipping", () => {
  const item = place("snow", 0, screen, "snow");
  const snow = styleFor("snow");
  const edge = layer(item, snow);
  assert.ok("clipPath" in edge);
  assert.deepEqual(edge.clipPath?.[0], [0, 0]);
  item.points = [
    [40, 40],
    [50, 70],
    [60, 30],
  ];
  const triangle = layer(item, snow);
  assert.ok("clipPath" in triangle);
  assert.deepEqual(triangle.clipPath?.[0], [40 / W, 40 / H]);
});
