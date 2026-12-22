import assert from "node:assert/strict";
import { it } from "node:test";
import { defaultLighting } from "../shared/widget/lighting.js";
import { createAtmosphereLayer, type DecorEffect } from "../shared/widget/schema.js";
import { defaultTextures } from "../shared/widget/textures.js";
import { isWidgetAnimated, resolvePads } from "./draw-widget.js";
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
