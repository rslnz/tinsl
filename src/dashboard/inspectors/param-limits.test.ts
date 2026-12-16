import assert from "node:assert/strict";
import { it } from "node:test";
import { blank, place, type Source, screen } from "../../shared/scene/scene.js";
import { formatFullness, formatGlow, formatSparkle, shapeLimits } from "./param-limits.js";

const hd = { width: 1920, height: 1080 };
const small: Source = { id: "cam", name: "Cam", box: [0, 0, 160, 120], z: 1 };

it("scales shape-dependent limits down for small shapes and caps them for full HD", () => {
  const full = shapeLimits(place("lights", blank, screen, "a", "s1"), hd, "lights");
  const tiny = shapeLimits(place("lights", blank, small, "b", "s2"), hd, "lights");

  assert.equal(full.lightsSize.max, 64);
  assert.equal(full.arcs.max, 16);
  assert.equal(full.weatherCount.max, 600);

  assert.ok(tiny.lightsSize.max < full.lightsSize.max);
  assert.ok(tiny.arcs.max < full.arcs.max);
  assert.ok(tiny.capDepth.max < full.capDepth.max);
  assert.ok(tiny.weatherCount.max < full.weatherCount.max);
  assert.ok(tiny.strandBulbs(10, 24).max < full.strandBulbs(40, 16).max);
});

it("formats discrete glow, sparkle, and fullness levels without raw percentages", () => {
  assert.deepEqual([0, 20, 40, 60, 80, 100].map(formatGlow), [
    "Off",
    "Subtle",
    "Soft",
    "Medium",
    "Bright",
    "Max",
  ]);
  assert.deepEqual([0, 20, 40, 60, 80, 100].map(formatSparkle), [
    "Off",
    "Subtle",
    "Light",
    "Medium",
    "Bright",
    "Max",
  ]);
  assert.deepEqual([50, 75, 100, 125, 150].map(formatFullness), [
    "Sparse",
    "Light",
    "Normal",
    "Full",
    "Lush",
  ]);
});
