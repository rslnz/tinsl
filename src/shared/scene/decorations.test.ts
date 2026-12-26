import assert from "node:assert/strict";
import { it } from "node:test";
import { createCutout } from "../geometry/cutouts.js";
import { standaloneFrame } from "../widget/standalone-frame.js";
import { isWidgetConfig } from "../widget/validation.js";
import { place, requiresClosedShape, screen, styleFor } from "./scene.js";
import { isSceneProject } from "./validation.js";
import { layer, widget } from "./widget.js";

const size = { width: 1280, height: 720 };
const kinds = ["lighting", "neon", "textures"] as const;

it("round-trips mixed decorations and rejects incomplete style data", () => {
  const items = kinds.map((k) => place(k, 0, screen, k));
  const styles = Object.fromEntries(kinds.map((k) => [k, styleFor(k)]));
  for (const item of items)
    if (item.style === "textures") item.cutouts = [createCutout(item, size, "circle")];
  const copy = JSON.parse(JSON.stringify({ items, styles })) as unknown;
  assert.ok(isSceneProject(copy));
  for (const k of kinds) {
    const invalid: typeof copy = structuredClone(copy);
    const effect = invalid.styles[k]?.effect;
    assert.ok(effect);
    delete effect[k];
    assert.equal(isSceneProject(invalid), false);
  }
});

it("keeps a shared contour closed until the last area decoration is removed", () => {
  const item = { ...place("neon", 0, screen, "n"), contour: "frame" };
  const mask = { ...place("textures", 0, screen, "f"), contour: "frame" };
  const styles = { n: styleFor("neon"), f: styleFor("textures") };
  assert.ok(requiresClosedShape(item, { items: [item, mask], styles }));
  assert.ok(!requiresClosedShape(item, { items: [item], styles }));
});

it("preserves lighting direction for an open edge", () => {
  const item = place("lighting", 0, screen, "a");
  const style = styleFor("lighting");
  const lighting = style.effect.lighting;
  assert.ok(lighting);
  lighting.tilt = 135;
  const track = layer({ ...item, edge: "Top" }, style);
  assert.ok("effects" in track);
  assert.equal(track.effects[0]?.lighting?.tilt, 135);
});

it("reserves space outside the source only for outward light", () => {
  const item = place("lighting", 0, screen, "a");
  const style = styleFor("lighting");
  const light = style.effect.lighting;
  assert.ok(light);
  light.distance = 35;
  const pads = () => standaloneFrame(size, [item], { a: style }).pads;
  light.side = "inside";
  assert.deepEqual(pads(), [0, 0, 0, 0]);
  light.side = "outside";
  assert.deepEqual(pads(), [35, 35, 35, 35]);
});

it("pads the ends and illuminated side of an open light", () => {
  const item = { ...place("lighting", 0, screen, "line"), edge: "Top" as const };
  const style = styleFor("lighting");
  const light = style.effect.lighting;
  assert.ok(light);
  Object.assign(light, { distance: 90, spread: 100, tilt: 0 });
  assert.deepEqual(standaloneFrame(size, [item], { line: style }).pads, [90, 100, 0, 100]);
});

it("includes both sides of a beam aimed along the top edge in the export", () => {
  const item = { ...place("lighting", 0, screen, "line"), edge: "Top" as const };
  const style = styleFor("lighting");
  const light = style.effect.lighting;
  assert.ok(light);
  Object.assign(light, { distance: 900, spread: 100, tilt: 90 });
  assert.deepEqual(standaloneFrame(size, [item], { line: style }).pads, [910, 900, 190, 0]);
});

it("validates partial lighting overrides in projects and live widgets", () => {
  const item = { ...place("lighting", 0, screen, "line"), edge: "Top" as const };
  const style = styleFor("lighting");
  const styles = { line: style };
  style.effect.segmentOverrides = { 0: { lighting: { distance: 75 }, visible: true } };
  assert.ok(isSceneProject({ items: [item], styles }));
  assert.ok(isWidgetConfig(widget([item], styles)));
  style.effect.segmentOverrides = { 0: { lighting: { distance: 1001 } } };
  assert.equal(isSceneProject({ items: [item], styles }), false);
  assert.equal(isWidgetConfig(widget([item], styles)), false);
});

it("excludes hidden lighting zones when padding standalone output", () => {
  const item = { ...place("lighting", 0, screen, "line"), edge: "Top" as const };
  const style = styleFor("lighting");
  style.dividers = { closed: false, cuts: [0.5] };
  style.effect.segmentOverrides = {
    0: { visible: false, lighting: { distance: 120 } },
    1: { lighting: { distance: 75, spread: 100 } },
  };
  const config = widget([item], { line: style });
  const track = config.layers[0];
  assert.ok(track && "effects" in track);
  const effect = track.effects[0];
  assert.ok(effect);
  assert.deepEqual(effect.zoneRuns, {
    0: [
      [0, 0.5, 0],
      [0.5, 1, 1],
    ],
  });
  assert.deepEqual(standaloneFrame(size, [item], { line: style }).pads, [75, 85, 0, 0]);
  effect.zoneRuns = { 0: [[0.8, 0.5, 0]] };
  assert.equal(isWidgetConfig(config), false);
});

it("expands the export for parallel neon lines", () => {
  const item = { ...place("neon", 0, screen, "a"), offset: 0 };
  const style = styleFor("neon");
  const neon = style.effect.neon;
  assert.ok(neon);
  const pads = () => standaloneFrame(size, [item], { a: style }).pads;
  const single = pads();
  neon.strips = 4;
  assert.ok(pads().every((n, i) => n > (single[i] ?? 0)));
});

it("rejects invalid area masks in a live widget before rendering", () => {
  const style = styleFor("textures");
  const textures = style.effect.textures;
  assert.ok(textures);
  const item = place("textures", 0, screen, "a");
  item.cutouts = [createCutout(item, size, "rectangle")];
  const config = widget([item], { a: style });
  assert.ok(isWidgetConfig(config));
  const broken = structuredClone(config);
  const track = broken.layers[0];
  assert.ok(track && "effects" in track);
  const mask = track.effects[0]?.textures?.cutouts?.[0];
  assert.ok(mask);
  mask.softness = -5;
  assert.equal(isWidgetConfig(broken), false);
});

it("checks common effect fields on tracks and segments in both projects and widgets", () => {
  const item = place("lights", 0, screen, "a");
  for (const patch of [
    { size: "24px" },
    { spacing: null },
    { visible: 0 },
    { segmentOverrides: { 0: { glow: "bright" } } },
  ]) {
    const style = styleFor("lights");
    Object.assign(style.effect, patch);
    const project = { items: [item], styles: { a: style } };
    assert.equal(isSceneProject(project), false);
    assert.equal(isWidgetConfig(widget(project.items, project.styles)), false);
  }
});
