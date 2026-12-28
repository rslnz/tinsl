import assert from "node:assert/strict";
import { it } from "node:test";
import { createCutout } from "../geometry/cutouts.js";
import { isDecorTrack } from "../widget/schema.js";
import { isWidgetConfig } from "../widget/validation.js";
import { batchesFor, batchKey, outputFrame, publicationFrame, translatedBox } from "./output.js";
import { hiddenSourceKey, place, pruneHidden, type Source, screen, styleFor } from "./scene.js";
import { isSceneProject } from "./validation.js";

const camera: Source = {
  id: "camera",
  input: "Camera",
  name: "Camera",
  z: 2,
  box: [120, 70, 360, 240],
};
const lights = place("lights", 0, camera, "lights");
const snow = place("snow", 0, screen, "snow", "snow", [camera]);
const styles = { lights: styleFor("lights"), snow: styleFor("snow"), cap: styleFor("cap") };
const video = { width: 1920, height: 1080 };

it("groups decorations by object even at the same level", () => {
  const cap = place("cap", 0, camera, "cap");
  const batches = batchesFor({ items: [lights, snow, cap], styles });

  assert.equal(snow.level, lights.level);
  assert.equal(batches.size, 2);
  assert.deepEqual(batches.get(batchKey(lights))?.items, [lights, cap]);
  assert.deepEqual(Object.keys(batches.get(batchKey(snow))?.styles ?? {}), ["snow"]);
});

it("keeps the channel stable on reorder and separates decorations behind the target", () => {
  assert.equal(batchKey(lights), batchKey({ ...lights, target: { ...camera, z: 4 }, level: 5 }));
  assert.notEqual(batchKey(lights), batchKey({ ...lights, level: 1 }));
});

it("preserves scene coordinates when fitting a browser source to its decoration", () => {
  const batch = batchesFor({ items: [lights], styles }).get(batchKey(lights));
  assert.ok(batch);

  const {
    box: [left, top, width, height],
    config,
  } = outputFrame(batch, video, true);
  assert.ok(width < video.width && height < video.height);

  const layer = config.layers[0];
  assert.ok(layer && isDecorTrack(layer) && layer.points?.[0]);
  const [x, y] = layer.points[0];

  assert.equal(Math.round(left + x * width), 180);
  assert.equal(Math.round(top + y * height), 105);
});

it("keeps scene-wide effects at canvas resolution", () => {
  const batch = batchesFor({ items: [snow], styles }).get(batchKey(snow));
  assert.ok(batch);
  assert.deepEqual(outputFrame(batch, video, true).box, [0, 0, 1920, 1080]);
});

it("carries the OBS origin into a resized full frame but recalculates a local crop", () => {
  const batch = batchesFor({ items: [lights], styles }).get(batchKey(lights));
  assert.ok(batch);
  const old = [72, -80, 1280, 720] as const;
  assert.deepEqual(publicationFrame(batch, video, false, [...old]).box, [72, -80, 1920, 1080]);
  assert.deepEqual(publicationFrame(batch, video, true, [...old]), outputFrame(batch, video, true));
});

it("moves the existing frame without recalculating padding on translation", () => {
  const before = batchesFor({ items: [lights], styles }).get(batchKey(lights));
  assert.ok(before);

  const target: Source = { ...camera, box: [146.666667, 90, 360, 240] };
  const next = { ...before, items: [{ ...lights, target }] };
  const box: [number, number, number, number] = [130, 65, 635, 462];

  assert.deepEqual(translatedBox(before, next, box, video), [170, 95, 635, 462]);
});

it("requires a render for size, visibility and effect changes", () => {
  const before = batchesFor({ items: [lights], styles }).get(batchKey(lights));
  assert.ok(before);

  const box: [number, number, number, number] = [130, 65, 635, 462];
  const resized: Source = { ...camera, box: [120, 70, 400, 240] };
  const resize = { ...before, items: [{ ...lights, target: resized }] };
  const hidden = { ...before, items: [{ ...lights, hidden: true }] };
  const recolored = { ...before, styles: { lights: styleFor("cap") } };

  for (const next of [resize, hidden, recolored])
    assert.equal(translatedBox(before, next, box, video), undefined);
});

it("expands only the overflowing sides of a cropped particle source", () => {
  const item = { ...snow, target: camera, offset: -14, insets: { Right: 10, Top: 0 } };
  const batch = batchesFor({ items: [item], styles }).get(batchKey(item));
  assert.ok(batch);
  const { box, config } = outputFrame(batch, video, true);
  assert.deepEqual(box, [159, 105, 561, 381]);
  const particles = config.layers[0];
  assert.ok(particles && !isDecorTrack(particles));
  assert.equal(particles.clipPath?.[0]?.[0], 0);
  assert.equal(particles.clipPath?.[2]?.[1], 1);
});

it("fits particle cutouts to cropped OBS sources without modifying the shared style", () => {
  const item = { ...snow, target: camera };
  const cut = createCutout(item, video, "rectangle");
  item.cutouts = [cut, { ...cut, id: "hidden", hidden: true }];
  const batch = batchesFor({ items: [item], styles }).get(batchKey(item));
  assert.ok(batch);
  const { config } = outputFrame(batch, video, true);
  const particles = config.layers[0];
  assert.ok(particles && !isDecorTrack(particles));
  assert.equal(particles.cutouts?.length, 1);
  const mask = particles.cutouts?.[0];
  assert.ok(mask);
  assert.deepEqual(
    mask.points.map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]),
    [
      [30, 30],
      [70, 30],
      [70, 70],
      [30, 70],
    ],
  );
  assert.equal(styles.snow.weather.cutouts, undefined);
  assert.ok(isWidgetConfig(config));
  mask.softness = 101;
  assert.equal(isWidgetConfig(config), false);
});

it("preserves hiddenScenes and hiddenSources on batches and hides them in outputFrame", () => {
  const srcKey = hiddenSourceKey(lights.scene, lights.target);
  const byScene = { items: [lights], styles, hiddenScenes: [lights.scene] };
  const bySource = { items: [lights], styles, hiddenSources: [srcKey] };

  assert.equal(isSceneProject(byScene), true);
  assert.equal(isSceneProject(bySource), true);

  const sceneBatch = batchesFor(byScene).get(batchKey(lights));
  const sourceBatch = batchesFor(bySource).get(batchKey(lights));
  assert.ok(sceneBatch && sourceBatch);

  assert.equal(sceneBatch.items[0]?.hidden, undefined);
  assert.deepEqual(sceneBatch.hiddenScenes, [lights.scene]);
  assert.deepEqual(sourceBatch.hiddenSources, [srcKey]);

  const visible = outputFrame({ ...sceneBatch, hiddenScenes: [] }, video, true);
  for (const batch of [sceneBatch, sourceBatch]) {
    const hidden = outputFrame(batch, video, true);
    assert.deepEqual(hidden.box, visible.box);
    assert.deepEqual(hidden.config, { ...visible.config, layers: [] });
  }
});

it("keeps the remaining layer in place when the widest decoration is hidden", () => {
  const flurry = { ...snow, target: camera, offset: -96 };
  const batch = batchesFor({ items: [flurry, lights], styles }).get(batchKey(lights));
  assert.ok(batch);

  const shown = outputFrame(batch, video, true);
  const hidden = outputFrame(
    { ...batch, items: [{ ...flurry, hidden: true }, lights] },
    video,
    true,
  );

  assert.deepEqual(hidden.box, shown.box);
  assert.deepEqual(hidden.config.layers, [shown.config.layers[1]]);
  assert.equal(shown.config.layers[1]?.id, lights.id);
  assert.ok(outputFrame({ ...batch, items: [lights] }, video, true).box[2] < shown.box[2]);
});

it("fits restored layers to the published box until the next edit", () => {
  const item = { ...snow, target: camera, hidden: true, offset: -96 };
  const batch = batchesFor({ items: [lights, item], styles }).get(batchKey(lights));
  assert.ok(batch);

  const published = outputFrame({ ...batch, items: [lights] }, video, true);
  const restored = outputFrame(batch, video, true, published.box);

  assert.deepEqual(restored.box, published.box);
  assert.deepEqual(restored.config.referenceSize, published.config.referenceSize);
  assert.equal(restored.config.layers.length, 1);

  const track = restored.config.layers[0];
  assert.ok(track && isDecorTrack(track) && track.points?.[0]);
  assert.equal(Math.round(restored.box[0] + track.points[0][0] * restored.box[2]), 180);
});

it("reserves a hidden segment's glow without changing its visibility in the widget", () => {
  const batch = batchesFor({ items: [lights], styles }).get(batchKey(lights));
  assert.ok(batch);

  const effect = styles.lights.effect;
  const style = (visible: boolean) => ({
    ...styles.lights,
    effect: { ...effect, segmentOverrides: { 0: { size: 96, glow: 95, visible } } },
  });

  const enabled = outputFrame({ ...batch, styles: { lights: style(true) } }, video, true);
  const disabled = outputFrame({ ...batch, styles: { lights: style(false) } }, video, true);

  assert.deepEqual(disabled.box, enabled.box);
  const layer = disabled.config.layers[0];
  assert.ok(layer && isDecorTrack(layer));
  assert.equal(layer.effects[0]?.segmentOverrides?.[0]?.visible, false);
});

it("rejects malformed hiddenSources and prunes hidden flags for empty scenes/sources", () => {
  assert.equal(isSceneProject({ items: [lights], styles, hiddenSources: [":cam"] }), false);
  assert.equal(isSceneProject({ items: [lights], styles, hiddenSources: ["0x"] }), false);
  assert.equal(
    isSceneProject({ items: [lights], styles, hiddenSources: ["99999999999999999999999:screen"] }),
    false,
  );

  const pruned = pruneHidden({
    items: [{ ...lights, style: "" }],
    styles: {},
    hiddenScenes: [0],
    hiddenSources: ["0:screen"],
  });
  assert.equal(pruned.hiddenScenes, undefined);
  assert.equal(pruned.hiddenSources, undefined);
});
