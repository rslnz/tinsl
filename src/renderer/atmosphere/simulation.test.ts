import assert from "node:assert/strict";
import { it } from "node:test";
import { SNOW_DEFAULTS } from "../../shared/widget/atmosphere-presets.js";
import { type AtmosphereLayer, createAtmosphereLayer } from "../../shared/widget/schema.js";
import { createRenderCache } from "../render-cache.js";
import { advanceAtmoSim, buildAtmoConfig, edgeOpacity } from "./simulation.js";
import { background, windField } from "./wind.js";

const gust = {
  x: 320,
  y: 180,
  period: 1,
  radius: 80,
  reach: 120,
  lean: 0,
  bend: 0,
  spin: 0,
  push: 200,
  rolls: [],
};

function simulation(patch: Partial<AtmosphereLayer>) {
  const layer = { ...createAtmosphereLayer("particles"), ...SNOW_DEFAULTS, ...patch };
  const cfg = buildAtmoConfig(layer, 1920, 1080);
  const cache = createRenderCache();
  const at = (seconds: number, currents = windField(cfg.wind, seconds)) =>
    advanceAtmoSim({ cache, seconds }, cfg, layer, 8, currents);
  return { at, cfg };
}

it("starts sparse layers with distinct depths in either order", () => {
  const firstIsNearer = new Set<boolean>();
  for (const seed of [1, 2, 3, 4]) {
    const { at, cfg } = simulation({ seed, variableWind: false });
    cfg.count = 2;
    const [a, b] = at(0).particles;
    assert.ok(a && b);
    const far = Math.min(a.nDepth, b.nDepth);
    const near = Math.max(a.nDepth, b.nDepth);
    assert.ok(far >= 0.25 && near < 0.75);
    assert.equal(near - far, 0.25);
    firstIsNearer.add(a.nDepth > b.nDepth);
  }

  assert.equal(firstIsNearer.size, 2);
});

it("keeps a returning flake on the same path after a density change", () => {
  function reentry(count: number) {
    const { at, cfg } = simulation({ seed: 42, wind: 0, sway: 0, variableWind: false });
    cfg.count = 2;
    const p = at(0).particles[1];
    assert.ok(p);
    Object.assign(p, { x: cfg.width + cfg.margin - 1, vx: 300 });
    cfg.count = count;
    const returned = at(1 / 30).particles[1];
    assert.equal(returned?.y, -cfg.margin);
    return returned;
  }

  assert.deepEqual(reentry(2), reentry(7));
});

it("returns slow crosswinds through the opposite edge without changing height", () => {
  for (const wind of [-12, 12]) {
    const { at, cfg } = simulation({ wind, sway: 0, variableWind: false });
    const p = at(0).particles[0];
    assert.ok(p);
    p.x = wind > 0 ? cfg.width + cfg.margin - 0.1 : -cfg.margin + 0.1;
    p.y = 500;
    at(1 / 30);
    assert.ok(Math.abs(p.x - (wind > 0 ? -cfg.margin + 0.3 : cfg.width + cfg.margin - 0.3)) < 1e-8);
    assert.ok(p.y > 500 && p.y < 502);
  }
});

it("returns gust-blown snow at the entrance without a long wait above the frame", () => {
  const { at, cfg } = simulation({ wind: 0, sway: 0, variableWind: false });
  const p = at(0).particles[0];
  assert.ok(p);
  p.x = cfg.width + cfg.margin - 0.1;
  p.vx = 200;
  at(1 / 30);
  assert.equal(p.y, -cfg.margin);
  assert.equal(p.vx, 0);
});

it("reintroduces blown flakes from the side with inward flow in a lull", () => {
  const { cfg, at } = simulation({ wind: 0.5, speed: 50, sway: 0, variableWind: false });
  const p = at(0).particles[0];
  assert.ok(p);
  Object.assign(p, { x: cfg.width + cfg.margin - 1, vx: 300, nDepth: 0.5 });
  at(1 / 30, [{ ...gust, x: -cfg.margin, radius: 5000 }]);
  assert.equal(p.x, -cfg.margin);
  assert.ok(p.vx > cfg.speed);
  assert.ok(p.y >= 0 && p.y <= cfg.height);
});

it("does not park weightless particles beyond the vertical boundary", () => {
  const { cfg, at } = simulation({ wind: 0, speed: 0, sway: 0, variableWind: false });
  const p = at(0).particles[0];
  assert.ok(p);
  Object.assign(p, { x: -cfg.margin + 1, vx: -300 });
  at(1 / 30, [{ ...gust, push: 0 }]);
  assert.equal(p.x, cfg.width + cfg.margin);
  assert.ok(p.y >= 0 && p.y <= cfg.height);
});

it("keeps fast wraps transparent until flakes re-enter the frame", () => {
  const { cfg, at } = simulation({ wind: 0, sway: 0, variableWind: false });
  const p = at(0).particles[0];
  assert.ok(p);
  p.y = cfg.height + cfg.margin - 1;
  p.vy = 4000;
  at(1 / 30);
  assert.ok(p.y < 0);
  assert.equal(edgeOpacity(cfg, p.x, p.y), 0);
  assert.equal(edgeOpacity(cfg, -cfg.margin / 4, 50), 0.5);
  assert.equal(edgeOpacity(cfg, 0, 50), 1);
});

it("fades wide images before their centers leave the frame", () => {
  const { cfg } = simulation({ size: 12, spin: 0 });
  const start = edgeOpacity(cfg, cfg.width - 120, 100, 120);
  const halfway = edgeOpacity(cfg, cfg.width - 48, 100, 120);
  const edge = edgeOpacity(cfg, cfg.width, 100, 120);
  assert.equal(start, 1);
  assert.equal(halfway, 0.5);
  assert.ok(edge > 0 && edge < 0.05);
  assert.equal(edgeOpacity(cfg, cfg.width + cfg.margin, 100, 120), 0);
});

it("moves distant flakes with the same gust more gently than the foreground", () => {
  // The fixture's core has an 80 px radius at 1080p.
  const { at } = simulation({
    wind: 10,
    speed: 0,
    sway: 0,
    variableWind: false,
    windScaleMin: 32,
    windScale: 32,
  });
  const [far, near] = at(0).particles;
  assert.ok(far && near);
  const start = { x: gust.x, y: gust.y, vx: 10, vy: 0, phase: Math.PI };
  Object.assign(far, start, { nDepth: 0 });
  Object.assign(near, start, { nDepth: 0.5 });
  at(1 / 60, [gust]);
  assert.ok(far.vx > 10);
  assert.ok(far.vx - 10 < (near.vx - 10) * 0.2);
});

it("preserves travel at low frame rates", () => {
  for (const fps of [60, 30, 15, 10]) {
    const { at } = simulation({ speed: 0, wind: 100, sway: 0, variableWind: false });
    const p = at(0).particles.find((p) => p.x > 0 && p.x < 1000);
    assert.ok(p);
    const origin = p.x;
    for (let i = 1; i <= fps * 5; i++) at(i / fps);
    assert.ok(Math.abs(p.x - origin - 500) < 1e-7);
  }
});

it("advances gusts and drift through the same intermediate states on a slow frame", () => {
  const patch = { wind: 90, gusts: 100, swirl: 80, drift: 100, density: 420 };
  const a = simulation(patch),
    b = simulation(patch);
  a.at(2);
  b.at(2);
  for (let i = 1; i <= 3; i++) a.at(2 + i / 30);
  const fast = a.at(2.1),
    slow = b.at(2.1);
  assert.ok(slow.powder?.drops.length);
  assert.equal(slow.powder.drops.length, fast.powder?.drops.length);
  for (const [i, p] of slow.powder.drops.entries()) {
    const q = fast.powder?.drops[i];
    assert.ok(q);
    assert.ok(Math.abs(p.age - q.age) < 1e-8 && Math.hypot(p.x - q.x, p.y - q.y) < 1e-8);
  }
});

it("lets existing powder travel and expire between gusts", () => {
  const { cfg, at } = simulation({
    drift: 100,
    gustDurationMin: 1,
    gustDuration: 1,
    gustIntervalMin: 3,
    gustInterval: 3,
  });
  assert.equal(windField(cfg.wind, 2).length, 0);
  const powder = at(2).powder;
  assert.ok(powder);
  const drop = {
    x: 20,
    y: 50,
    vx: 80,
    vy: 0,
    width: 12,
    angle: 0,
    age: 0,
    life: 0.03,
    slip: 0,
    tile: 0,
  };
  powder.drops.push(drop);
  at(2.02);
  assert.ok(drop.x > 20 && drop.age > 0);
  assert.equal(at(2.04).powder?.drops.length, 0);
});

it("starts added flakes at the current background velocity", () => {
  const { cfg, at } = simulation({
    dynamicWind: true,
    windPeriod: 1,
    windHold: 0,
    variableWind: false,
    sway: 0,
  });
  const sim = at(1);
  const before = sim.particles.length;
  cfg.count++;
  const added = at(1).particles[before];
  assert.ok(added);
  assert.notEqual(added.vx, background(cfg.wind, 0).speed);
  assert.equal(added.vx, background(cfg.wind, 1).speed);
});

it("keeps existing particle positions when the layer size changes", () => {
  const layer = { ...createAtmosphereLayer("particles"), ...SNOW_DEFAULTS, wind: 0, sway: 0 };
  const cache = createRenderCache();
  const a = buildAtmoConfig(layer, 1920, 1080);
  const b = buildAtmoConfig(layer, 1922.35, 1080);
  const first = advanceAtmoSim({ cache, seconds: 1 }, a, layer, 8, windField(a.wind, 1));
  const snapshot = first.particles.slice(0, 10).map((p) => [p.x, p.y]);
  const second = advanceAtmoSim({ cache, seconds: 1 }, b, layer, 8, windField(b.wind, 1));
  assert.equal(second, first);
  assert.deepEqual(
    second.particles.slice(0, 10).map((p) => [p.x, p.y]),
    snapshot,
  );
});

it("redistributes particles when a hidden 1x1 canvas grows to full resolution", () => {
  const layer = { ...createAtmosphereLayer("particles"), ...SNOW_DEFAULTS, wind: 0, sway: 0 };
  const cache = createRenderCache();
  const tiny = buildAtmoConfig(layer, 1, 1);
  const full = buildAtmoConfig(layer, 1280, 720);
  advanceAtmoSim({ cache, seconds: 0 }, tiny, layer, 8, windField(tiny.wind, 0));
  const grown = advanceAtmoSim({ cache, seconds: 0.1 }, full, layer, 8, windField(full.wind, 0.1));
  assert.ok(grown.particles.some((p) => p.x > 640 && p.y > 360));
});

it("fills the entire new area on a landscape to portrait change at zero velocity", () => {
  const layer = {
    ...createAtmosphereLayer("particles"),
    density: 400,
    speed: 0,
    wind: 0,
    sway: 0,
    spin: 0,
    variableWind: false,
  };
  const cache = createRenderCache();
  const before = buildAtmoConfig(layer, 1920, 1080);
  const after = buildAtmoConfig(layer, 1080, 1920);
  advanceAtmoSim({ cache, seconds: 0 }, before, layer, 8, []);
  const particles = advanceAtmoSim({ cache, seconds: 1 }, after, layer, 8, []).particles;
  assert.equal(particles.length, after.count);
  assert.ok(
    particles.filter((p) => p.y > 1120 && p.y < 1920 && p.x >= 0 && p.x < 1080).length >
      after.count * 0.3,
  );
});
