import assert from "node:assert/strict";
import { it } from "node:test";
import { defaultLighting } from "../shared/widget/lighting.js";
import { createAtmosphereLayer, type DecorEffect } from "../shared/widget/schema.js";
import { defaultTextures } from "../shared/widget/textures.js";
import { fogSampleTime } from "./atmosphere/fog.js";
import { isWidgetAnimated, resolvePads } from "./draw-widget.js";
import { trackSignaturesOf } from "./effect-bounds.js";
import { EffectCache } from "./effect-cache.js";

it("preserves large spotlight margins that fit the frame", () => {
  assert.deepEqual(resolvePads([0, 0, 3100, 1650], 3570, 4180), [0, 0, 3100, 1650]);
});

it("keeps a static garland active when a single segment blinks", () => {
  const effect: DecorEffect = {
    id: "lights",
    type: "garland",
    blinkMode: "off",
    segmentOverrides: { 0: { blinkMode: "wave" } },
  };

  assert.ok(
    isWidgetAnimated({
      id: "canvas",
      type: "canvas",
      layers: [{ id: "track", kind: "path", effects: [effect] }],
    }),
  );
});

it("animates a visible lighting segment even when global motion is off", () => {
  const effect: DecorEffect = { id: "light", type: "lighting", lighting: defaultLighting() };
  const active = () =>
    isWidgetAnimated({
      id: "canvas",
      type: "canvas",
      layers: [{ id: "track", kind: "path", effects: [effect] }],
    });
  assert.equal(active(), false);
  const section = { lighting: { motion: "pulse" as const }, visible: true };
  effect.segmentOverrides = { 0: section };
  assert.equal(active(), true);
  section.visible = false;
  assert.equal(active(), false);
});

it("preserves position across rate changes and time spent with motion off", () => {
  const cache = new EffectCache();
  assert.equal(cache.cycles("a", 10, 2), 20);
  assert.equal(cache.cycles("a", 11, 4), 22);
  assert.equal(cache.cycles("a", 12, 0), 26);
  assert.equal(cache.cycles("a", 17, 4), 26);
  assert.equal(cache.cycles("a", 18, 4), 30);
});

it("keeps texture-only widgets static", () => {
  const textures = defaultTextures();
  textures.profile = "dust";
  assert.equal(
    isWidgetAnimated({
      id: "c",
      type: "canvas",
      layers: [{ id: "t", kind: "path", effects: [{ id: "a", type: "textures", textures }] }],
    }),
    false,
  );
});

it("stops still fog and resumes when an atmosphere component moves", () => {
  const layer = {
    ...createAtmosphereLayer("fog"),
    particlesEnabled: false,
    haze: 50,
    turbulence: 0,
  };
  const active = () => isWidgetAnimated({ type: "canvas", id: "w", layers: [layer] });
  assert.equal(active(), false);
  layer.turbulence = 30;
  assert.equal(active(), true);
  layer.turbulence = 0;
  layer.wind = 80;
  assert.equal(active(), true);
  layer.haze = 0;
  assert.equal(active(), false);
  layer.drift = 70;
  assert.equal(active(), false);
});

it("samples moving fog at the supplied time even on high refresh displays", () => {
  const layer = { ...createAtmosphereLayer("fog"), haze: 50, turbulence: 20 };
  const time = 3 + 1 / 144;
  assert.equal(fogSampleTime(layer, time), time);
});

it("keeps a fixed fog sample while particles animate", () => {
  const layer = { ...createAtmosphereLayer("snow"), haze: 50, turbulence: 0, wind: 0 };
  assert.ok(isWidgetAnimated({ type: "canvas", id: "w", layers: [layer] }));
  assert.equal(fogSampleTime(layer, 0), fogSampleTime(layer, 10));
});

it("never renders wind without particles or fog", () => {
  const layer = {
    ...createAtmosphereLayer("w"),
    particlesEnabled: false,
    drift: 80,
    wind: 0,
    gusts: 90,
    swirl: 50,
    variableWind: false,
  };
  const active = () => isWidgetAnimated({ type: "canvas", id: "wind", layers: [layer] });
  assert.equal(active(), false);
  layer.wind = -120;
  layer.variableWind = true;
  assert.equal(active(), false);
});

it("keeps fog static at full calm unless gusts are active", () => {
  const layer = {
    ...createAtmosphereLayer("fog"),
    particlesEnabled: false,
    haze: 40,
    turbulence: 0,
    dynamicWind: true,
    windCalm: 100,
    gusts: 0,
  };
  const active = () => isWidgetAnimated({ type: "canvas", id: "fog", layers: [layer] });
  assert.equal(active(), false);
  layer.gusts = 30;
  assert.equal(active(), true);
  layer.haze = 0;
  assert.equal(active(), false);
});

it("keeps cached decor layouts for untouched tracks when another layer changes", () => {
  const cache = new EffectCache();
  const canvas = { width: 1920, height: 1080 } as HTMLCanvasElement;
  const track1 = {
    id: "t1",
    kind: "path" as const,
    effects: [{ id: "e1", type: "garland" as const }],
  };
  const track2 = {
    id: "t2",
    kind: "path" as const,
    effects: [{ id: "e2", type: "garland" as const }],
  };
  const atmo = createAtmosphereLayer("a1");

  cache.begin({ id: "w", type: "canvas", layers: [track1, track2, atmo] }, canvas);
  let builds1 = 0;
  let builds2 = 0;
  cache.track("t1");
  cache.wire("w1", () => {
    builds1++;
    return { curve: [], layout: { step: 10, offset: 0 } };
  });
  cache.track("t2");
  cache.wire("w2", () => {
    builds2++;
    return { curve: [], layout: { step: 10, offset: 0 } };
  });

  // Editing track1 and atmosphere must not invalidate track2's cached layout.
  const nextTrack1 = { ...track1, effects: [{ id: "e1", type: "garland" as const, size: 30 }] };
  const nextAtmo = { ...atmo, haze: 80 };
  cache.begin({ id: "w", type: "canvas", layers: [nextTrack1, track2, nextAtmo] }, canvas);
  cache.track("t1");
  cache.wire("w1", () => {
    builds1++;
    return { curve: [], layout: { step: 10, offset: 0 } };
  });
  cache.track("t2");
  cache.wire("w2", () => {
    builds2++;
    return { curve: [], layout: { step: 10, offset: 0 } };
  });
  assert.equal(builds1, 2);
  assert.equal(builds2, 1);
});

it("keeps frame changes separate from edits to a reused track", () => {
  const track = {
    id: "wire",
    kind: "path" as const,
    effects: [{ id: "lights", type: "garland" as const }],
  };
  const config = { id: "w", type: "canvas" as const, layers: [track] };
  const original = trackSignaturesOf(config);
  const resized = trackSignaturesOf({ ...config, pads: [0, 10, 0, 20] }, original);
  assert.notEqual(resized.get("wire")?.frame, original.get("wire")?.frame);
  assert.equal(resized.get("wire")?.content, original.get("wire")?.content);
  const moved = trackSignaturesOf(
    { ...config, layers: [{ ...track, points: [[0.5, 0.5]] }] },
    original,
  );
  assert.notEqual(moved.get("wire")?.content, original.get("wire")?.content);
  assert.equal(trackSignaturesOf({ ...config, layers: [] }, original).size, 0);
});
