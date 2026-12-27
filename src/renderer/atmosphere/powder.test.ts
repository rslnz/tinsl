import assert from "node:assert/strict";
import { it } from "node:test";
import { createAtmosphereLayer } from "../../shared/widget/schema.js";
import type { AtmoSim } from "../render-cache.js";
import { advancePowder } from "./powder.js";
import { buildAtmoConfig } from "./simulation.js";
import type { Current } from "./wind.js";

const layer = { ...createAtmosphereLayer("snow"), gusts: 100, drift: 100 };
const gust: Current = {
  x: 80,
  y: 16,
  radius: 200,
  reach: 200,
  period: 1,
  push: 90,
  spin: 0,
  rolls: [],
  lean: 0,
  bend: 0,
};

function cluster(x: number, count: number) {
  return Array.from({ length: count }, () => ({
    x,
    y: 16,
    vx: 120,
    vy: 0,
    lift: 1,
    calmX: 0,
    calmY: 0,
    nDepth: 0,
    rot: 0,
    rotSign: 0,
    flip: 0,
    phase: 0,
  }));
}

const packet = {
  x: 80,
  y: 16,
  vx: 0,
  vy: 0,
  age: 0,
  angle: 0,
  life: 2,
  width: 8,
  slip: 0,
  tile: 1,
};

it("reduces new powder where earlier packets overlap the moving flakes", () => {
  const fixed = { ...layer, seed: 42 };
  const cfg = buildAtmoConfig(fixed, 160, 32);
  function emitted(x: number) {
    const drops = Array.from({ length: 12 }, () => ({ ...packet, x }));
    // Slow horizontal motion confines the deposit to the central cell.
    const particles = cluster(80, 64).map((p) => ({ ...p, vx: 2 }));
    const sim = { particles, lastT: 0, powder: { drops } };
    advancePowder(cfg, fixed, sim, [gust], 0.5, 1 / 30);
    return drops.length - 12;
  }

  assert.equal(emitted(128), 1);
  assert.equal(emitted(80), 0);
});

it("separates packets across the flow without reversing their drift", () => {
  const cfg = buildAtmoConfig(layer, 160, 32);
  const a = { ...packet, slip: -0.3 };
  const b = { ...packet, slip: 0.3 };
  const sim = { particles: cluster(80, 8), lastT: 0, powder: { drops: [a, b] } };
  advancePowder(cfg, layer, sim, [], 0.5, 1 / 60);
  assert.ok(a.x > packet.x && b.x > packet.x);
  assert.ok(a.y < packet.y && b.y > packet.y);
});

it("spawns powder in first-touch order on both ordinary and extremely wide grids", () => {
  function spawn(width: number) {
    const cfg = buildAtmoConfig(layer, width, 32);
    const sim: AtmoSim = { particles: [...cluster(128, 64), ...cluster(32, 64)], lastT: 0 };
    advancePowder(cfg, layer, sim, [gust], 0.5, 1 / 30);
    return sim.powder?.drops ?? [];
  }

  const drops = spawn(160);
  const firstLeft = drops.findIndex((p) => p.x < 80);
  assert.ok(firstLeft > 0 && drops.slice(firstLeft).every((p) => p.x < 80));
  assert.deepEqual(spawn(2 ** 60), drops);
});

it("transports powder just outside a border without wrapping a distant packet onto another row", () => {
  const cfg = buildAtmoConfig(layer, 160, 32);
  const edge = { ...packet, x: -16 };
  // With 17 columns at 16 px spacing this aliases x=0 on the next row.
  const distant = { ...edge, x: 272, y: 0 };
  const sim: AtmoSim = { particles: cluster(0, 4), lastT: 0, powder: { drops: [edge, distant] } };
  advancePowder(cfg, layer, sim, [], 0.5, 1 / 60);
  assert.ok(edge.vx > 0);
  assert.equal(distant.vx, 0);
});
