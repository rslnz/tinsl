import assert from "node:assert/strict";
import { it } from "node:test";
import {
  blank,
  H,
  type Placement,
  place,
  type Source,
  screen,
  styleFor,
  W,
} from "../../shared/scene/scene.js";
import { appendCanvas, pasteZones, sourceProject, withStyle } from "./widget-copy.js";

const webcam: Source = { id: "cam", name: "Camera", box: [100, 50, W / 2, H / 2], z: 4 };
const style = styleFor("lights");
const empty = { items: [], styles: {} };

it("isolates the selected source and its styles from the OBS project", () => {
  const items = [place("lights", 0, webcam, "a"), place("lights", 0, screen, "b")];
  const project = sourceProject(items, { a: style, b: style }, webcam);

  assert.deepEqual(Object.keys(project.styles), ["a"]);
  assert.notEqual(project.styles.a, style);
  assert.equal(project.items.length, 1);
  assert.equal(project.items[0]?.scene, blank);
  assert.equal(project.items[0]?.target.id, screen.id);
});

it("binds whole-widget layers to the selected OBS source", () => {
  const canvas = { items: [place("lights", blank, screen, "a")], styles: { a: style } };
  const { project, id } = appendCanvas(canvas, empty, 2, [webcam], webcam);
  const item = project.items[0];

  assert.notEqual(id, "a");
  assert.equal(item?.target.id, webcam.id);
  assert.equal(item?.level, 5);
  assert.equal(item?.scene, 2);
  assert.notEqual(project.styles[id], style);
});

it("binds widget paths to the chosen OBS source and keeps shared contours linked", () => {
  const item = place("lights", blank, screen, "a");
  item.contour = "original";
  item.points = [
    [0, 0],
    [300, 120],
  ];
  const canvas = { items: [item, { ...item, id: "b" }], styles: { a: style } };
  const { project } = appendCanvas(canvas, empty, 0, [webcam], webcam);
  const [first, second] = project.items;

  assert.equal(first?.target.id, webcam.id);
  assert.deepEqual(first?.target.box, webcam.box);
  assert.deepEqual(first?.points, [
    [100, 50],
    [250, 110],
  ]);
  assert.notEqual(first?.contour, "original");
  assert.equal(first?.contour, second?.contour);
});

it("maps the widget path into the chosen source without creating a custom source", () => {
  const layer = place("lights", blank, screen, "a");
  layer.points = [
    [20, 40],
    [220, 120],
  ];
  const { project } = appendCanvas(
    { items: [layer], styles: { a: style } },
    empty,
    0,
    [webcam],
    webcam,
  );
  assert.equal(project.items[0]?.target.id, webcam.id);
  assert.deepEqual(project.items[0]?.points, [
    [110, 70],
    [210, 110],
  ]);
  assert.deepEqual(project.items[0]?.target.box, webcam.box);
});

it("keeps distinct widget paths independent when copied to OBS", () => {
  const a = place("lights", blank, screen, "a");
  a.contour = "c1";
  a.points = [
    [0, 0],
    [400, 100],
  ];
  const b = place("lights", blank, screen, "b");
  b.contour = "c2";
  b.points = [
    [0, 200],
    [400, 300],
  ];
  const { project } = appendCanvas(
    { items: [a, b], styles: { a: style, b: style } },
    empty,
    0,
    [webcam],
    webcam,
  );
  const [first, second] = project.items;

  assert.equal(first?.target.id, webcam.id);
  assert.equal(second?.target.id, webcam.id);
  assert.notEqual(first?.contour, second?.contour);
});

it("pastes an independent style without changing the geometry or linked decorations", () => {
  const one = place("lights", 0, webcam, "one", "shared");
  const two = place("lights", 1, screen, "two", "shared");
  const incoming = styleFor("lights");
  incoming.effect.size = 53;
  const result = withStyle({ items: [one, two], styles: { shared: style } }, one, incoming);
  const updated = result.items[0];
  assert.ok(updated);
  assert.notEqual(updated.style, "shared");
  assert.deepEqual({ ...updated, style: "shared" }, one);
  assert.equal(result.styles.shared, style);
  assert.equal(result.items[1], two);
  assert.notEqual(result.styles[updated.style], incoming);
  assert.deepEqual(result.styles[updated.style], incoming);
});

it("maps OBS source contour points back into widget canvas coordinates", () => {
  const item = place("lights", 0, webcam, "a");
  item.points = [
    [110, 70],
    [210, 110],
  ];
  const project = sourceProject([item], { a: style }, webcam);
  assert.deepEqual(project.items[0]?.points, [
    [20, 40],
    [220, 120],
  ]);
});

it("pastes only local appearance and keeps the destination seed and visibility", () => {
  const target = styleFor("lights");
  target.effect.seed = 42;
  target.effect.segmentOverrides = { 1: { visible: false } };
  const source = styleFor("lights");
  source.effect.seed = 17;
  source.effect.wireStyle = "braid";
  const result = pasteZones(target, source, [1]);
  assert.equal(result.effect.seed, 42);
  assert.equal(result.effect.segmentOverrides?.[1]?.visible, false);
  assert.equal(result.effect.segmentOverrides?.[1]?.seed, undefined);
  assert.equal(result.effect.segmentOverrides?.[1]?.wireStyle, "braid");
});

it("scales relative handles without the destination offset when copying in either direction", () => {
  const item: Placement = {
    ...place("lights", blank, screen, "a"),
    points: [
      [0, 100],
      [300, 120],
    ],
    curves: { 0: { outgoing: [20, 10] } },
  };
  const { project } = appendCanvas(
    { items: [item], styles: { a: style } },
    empty,
    0,
    [webcam],
    webcam,
  );
  assert.deepEqual(project.items[0]?.points?.[0], [100, 100]);
  assert.deepEqual(project.items[0]?.curves?.[0]?.outgoing, [10, 5]);
  const restored = sourceProject(project.items, project.styles, webcam);
  assert.deepEqual(restored.items[0]?.curves?.[0]?.outgoing, [20, 10]);
});

it("keeps empty contours valid when copying a widget to OBS", () => {
  const shape = { ...place("lights", blank, screen, "x", ""), contour: "x" };
  const { project } = appendCanvas({ items: [shape], styles: {} }, empty, 0, [webcam], webcam);
  assert.equal(project.items[0]?.style, "");
  assert.ok(project.items[0]?.contour);
  assert.deepEqual(project.styles, {});
});

it("pastes lighting to selected segments without revealing hidden ones", () => {
  const source = styleFor("lighting"),
    target = styleFor("lighting");
  target.effect.segmentOverrides = { 2: { visible: false } };
  const next = pasteZones(target, source, [1, 2]);
  const local = next.effect.segmentOverrides;
  assert.deepEqual(local?.[1]?.lighting, source.effect.lighting);
  assert.notEqual(local?.[1]?.lighting, local?.[2]?.lighting);
  assert.equal(local?.[2]?.visible, false);
  assert.equal(local?.[0], undefined);
});

it("pastes only defined local settings for winter decorations and tinsel", () => {
  for (const kind of ["tinsel", "cap", "icicles"] as const) {
    const source = styleFor(kind);
    delete source.effect.jitter;
    const pasted = pasteZones(styleFor(kind), source, [0]).effect.segmentOverrides?.[0];
    assert.ok(pasted?.colors);
    assert.ok(!("jitter" in pasted) && !("blinkMode" in pasted) && !("bulbShapes" in pasted));
    assert.equal("itemCount" in pasted, kind === "icicles");
    assert.equal("overhang" in pasted, kind === "cap");
  }
});
