import assert from "node:assert/strict";
import { it } from "node:test";
import { SNOW_DEFAULTS } from "../../shared/widget/atmosphere-presets.js";
import { type AtmosphereLayer, createAtmosphereLayer } from "../../shared/widget/schema.js";
import { createRenderCache } from "../math.js";
import { advanceAtmoSim, buildAtmoConfig } from "./simulation.js";
import { background, windField } from "./wind.js";

function simulation(patch: Partial<AtmosphereLayer>) {
  const layer = { ...createAtmosphereLayer("particles"), ...SNOW_DEFAULTS, ...patch };
  const cfg = buildAtmoConfig(layer, 1920, 1080);
  const cache = createRenderCache();
  const at = (seconds: number) =>
    advanceAtmoSim({ cache, seconds }, cfg, layer, 8, windField(cfg.wind, seconds));
  return { at, cfg };
}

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

it("returns gust-blown snow above the frame in calm air", () => {
  const { at, cfg } = simulation({ wind: 0, sway: 0, variableWind: false });
  const p = at(0).particles[0];
  assert.ok(p);
  p.x = cfg.width + cfg.margin - 0.1;
  p.vx = 200;
  at(1 / 30);
  assert.ok(p.y < -cfg.margin);
  assert.equal(p.vx, 0);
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
