import assert from "node:assert/strict";
import { it } from "node:test";
import { createAtmosphereLayer } from "../../shared/widget/schema.js";
import { localGust, response } from "./powder.js";
import { background, currentAt, minRollRadius, velocity, windField, windOf } from "./wind.js";

const layer = {
  ...createAtmosphereLayer("a"),
  wind: 160,
  gusts: 50,
  swirl: 95,
  gustInterval: 2,
  gustIntervalMin: 2,
  gustDuration: 6,
  gustDurationMin: 6,
};
const wind = windOf(layer, 960, 540, 42);

it("keeps steady transport with variable wind disabled and restores the saved field", () => {
  const off = windOf({ ...layer, variableWind: false }, 960, 540, 42);
  assert.deepEqual(windField(off, 1), []);
  assert.equal(velocity(off.speed, [], 5, 10).vx, 160);
  assert.equal(windField(wind, 1).length, 3);
});

it("mirrors the air velocity on reversal, regardless of fall speed", () => {
  const reverse = windOf({ ...layer, wind: -160, speed: 420 }, 960, 540, 42);
  const currents = windField(wind, 1);
  const mirror = windField(reverse, 1);

  for (const c of currents) {
    const check = (x: number, y: number) => {
      const a = velocity(wind.speed, currents, x, y);
      const b = velocity(reverse.speed, mirror, 960 - x, y);
      assert.ok(Math.abs(a.vx + b.vx) < 1e-6 && Math.abs(a.vy - b.vy) < 1e-6);
      assert.ok(Math.abs(a.energy - b.energy) < 1e-6);
    };

    check(c.x + c.radius * 0.3, c.y);
    for (const roll of c.rolls) check(roll.x + 0.5 / roll.invReach, roll.y + 0.2 / roll.invRadius);
  }
});

it("positions wind centers inside the decorated region at peak strength", () => {
  const local = windOf(
    {
      ...layer,
      clipPath: [
        [0.5, 0.5],
        [0.75, 0.5],
        [0.75, 0.75],
        [0.5, 0.75],
      ],
    },
    1280,
    720,
    42,
  );
  assert.deepEqual([local.left, local.top, local.width, local.height], [640, 360, 320, 180]);
});

it("blends into the background wind without compressing the dust", () => {
  const field = windField(wind, 1);
  const c = field[0];
  assert.ok(c);

  const check = (x: number, y: number) => {
    const h = 0.01;
    const at = (dx: number, dy: number) => velocity(wind.speed, field, x + dx, y + dy);
    const divergence = (at(h, 0).vx - at(-h, 0).vx + at(0, h).vy - at(0, -h).vy) / (2 * h);
    assert.ok(Math.abs(divergence) < 0.0001);
  };

  check(c.x + c.radius * 0.16, c.y + c.radius * 0.22);
  const roll = c.rolls[0];
  assert.ok(roll);
  check(roll.x + 0.4 / roll.invReach, roll.y + 0.3 / roll.invRadius);
});

it("turns smoothly through zero and integrates drift for fog", () => {
  const w = windOf({ ...layer, dynamicWind: true, windLimit: 130, windPeriod: 3 }, 960, 540, 42);
  const speeds = [];
  for (let i = 0; i < 400; i++) {
    const t = i / 10;
    const { speed } = background(w, t);
    speeds.push(speed);
    const actual = (background(w, t + 0.001).offset - background(w, t - 0.001).offset) / 0.002;
    assert.ok(speed >= -130 && speed <= 130 && Math.abs(actual - speed) < 0.001);
  }

  assert.ok(Math.min(...speeds) < 0 && Math.max(...speeds) > 0);
});

it("samples a repeatable range for each gust and keeps its timing fixed", () => {
  const w = windOf(
    { ...layer, gustDurationMin: 2, gustDuration: 7, gustIntervalMin: 1, gustInterval: 5 },
    960,
    540,
    42,
  );
  for (let i = -2; i < 130; i++) {
    const first = currentAt(w, 0, i),
      next = currentAt(w, 0, i + 1);
    const gap = next.start - first.start;
    assert.ok(gap >= 1 && gap <= 5 && first.period >= 2 && first.period <= 7);
    assert.equal(currentAt(w, first.start + 1, i).period, first.period);
    assert.ok(
      windField(w, first.start + 1).some((c) => c.x === currentAt(w, first.start + 1, i).x),
    );
  }
});
it("allows gaps and fixed endpoints", () => {
  const w = windOf(
    {
      ...layer,
      gustMin: 50,
      swirlMin: 95,
      windScaleMin: 100,
      windScale: 100,
      gustInterval: 5,
      gustIntervalMin: 5,
      gustDurationMin: 2,
      gustDuration: 2,
    },
    960,
    540,
    42,
  );
  assert.equal(currentAt(w, 1, 0).push, 150);
  assert.equal(currentAt(w, 6, 1).push, 150);
  assert.equal(windField(w, 3).length, 0);
});

it("glides to intermediate speeds and holds them for minutes", () => {
  const w = windOf(
    { ...layer, dynamicWind: true, windLimit: 220, windPeriod: 1200, windHold: 600 },
    960,
    540,
    42,
  );
  const speed = (t: number) => background(w, t).speed;
  assert.ok(Math.abs(speed(1200)) < 220);
  assert.equal(speed(1200), speed(1750));
  assert.ok(Math.abs(speed(600) - (speed(0) + speed(1200)) / 2) < 1e-8);
  assert.ok(Math.abs(speed(1200) - speed(1800)) < 1e-8);
  const targets = Array.from({ length: 200 }, (_, i) => speed(1800 * i));
  assert.ok(targets.some((v, i) => v * (targets[i + 1] ?? 0) > 0));
});

it("lets gusts travel in either direction during a lull without turning mid-gust", () => {
  const calm = { ...wind, speed: 0 };
  const directions = new Set<number>();

  for (let i = 0; i < 12; i++) {
    const { start, period } = currentAt(calm, 0, i);
    const early = currentAt(calm, start + period * 0.25, i);
    const late = currentAt(calm, start + period * 0.75, i);
    assert.equal(Math.sign(early.push), Math.sign(late.push));
    directions.add(Math.sign(early.push));
  }

  assert.deepEqual(directions, new Set([-1, 1]));
});

it("builds and releases texture from the deviation from calm motion", () => {
  assert.equal(response(0, 0, 0.04), 0);
  const hit = response(0, 150, 0.04);
  assert.ok(hit > response(0, 50, 0.04) && hit < 1);
  const tail = response(hit, 0, 0.04);
  assert.ok(tail > 0 && tail < hit);
});

it("keeps travel continuous through the end of the speed sequence", () => {
  const w = windOf({ ...layer, dynamicWind: true, windPeriod: 600, windHold: 0 }, 960, 540, 42);
  for (const time of [0, 600, 600 * 200]) {
    const a = background(w, time - 0.001);
    const b = background(w, time + 0.001);
    assert.ok(Math.abs(a.speed - b.speed) < 0.001);
    assert.ok(Math.abs((b.offset - a.offset) / 0.002 - a.speed) < 0.001);
  }
});

it("balances travel and limits same-direction runs across the loop", () => {
  for (const seed of [0, 42, 57, 399, 992]) {
    const w = windOf({ ...layer, dynamicWind: true, windPeriod: 6, windHold: 3 }, 960, 540, seed);
    const speeds = Array.from({ length: 200 }, (_, i) => background(w, i * 9).speed);
    const moving = speeds.filter((v) => v !== 0);
    assert.equal(moving.length, 140);
    assert.equal(moving.filter((v) => v >= 90).length, 20);
    assert.equal(moving.filter((v) => v <= -90).length, 20);
    const wrapped = moving.concat(moving.slice(0, 2));
    for (let i = 0; i < moving.length; i++) {
      const triple = wrapped.slice(i, i + 3);
      assert.ok(Math.min(...triple) < 0 && Math.max(...triple) > 0);
    }

    assert.ok(Math.abs(background(w, speeds.length * 9).offset) < 1e-7);
  }
});

it("holds exact calm without stopping independent gusts", () => {
  const w = windOf(
    { ...layer, dynamicWind: true, windLimit: 450, windPeriod: 6, windHold: 3 },
    960,
    540,
    42,
  );
  const t = Array.from({ length: 200 }, (_, i) => 6 + 9 * i).find(
    (t) => background(w, t).speed === 0,
  );
  assert.ok(t !== undefined);
  assert.equal(background(w, t + 2.99).speed, 0);
  assert.equal(background(w, t).offset, background(w, t + 2.99).offset);
  assert.ok(windField(w, t + 1).some((c) => c.push !== 0));
});

it("allocates exact percentages including odd values and single-zone extremes", () => {
  for (const [windCalm, windStrong] of [
    [17, 39],
    [100, 0],
    [0, 100],
    [0, 0],
    [99, 1],
  ] as const) {
    const w = windOf(
      {
        ...layer,
        dynamicWind: true,
        windLimit: 100,
        windCalm,
        windStrong,
        windPeriod: 1,
        windHold: 0,
      },
      960,
      540,
      42,
    );
    const values = Array.from({ length: 200 }, (_, i) => background(w, i).speed);
    assert.equal(values.filter((v) => v === 0).length, 2 * windCalm);
    assert.equal(values.filter((v) => v >= 50).length, windStrong);
    assert.equal(values.filter((v) => v <= -50).length, windStrong);
    assert.ok(Math.abs(background(w, 200).offset) < 1e-7);
  }
});

it("uses the dominant local gust for drift and ignores distant gusts", () => {
  const a = currentAt(wind, 3, 0);
  const b = { ...a, radius: a.radius * 2, period: 10, push: a.push * 2 };
  assert.equal(localGust([a, b], a.x, a.y), b);
  assert.equal(localGust([b, a], a.x, a.y), b);
  assert.equal(localGust([a, b], a.x + 3 * a.reach, a.y), undefined);
});

it("falls back to finite wind settings for malformed widget inputs", () => {
  const w = windOf(
    {
      ...layer,
      dynamicWind: true,
      windCalm: NaN,
      windStrong: Infinity,
      gustInterval: NaN,
      windScaleMin: NaN,
    },
    960,
    540,
    42,
  );
  assert.deepEqual(
    w,
    windOf(
      { ...layer, dynamicWind: true, gustInterval: undefined, windScaleMin: undefined },
      960,
      540,
      42,
    ),
  );
});

it("stretches strong rolls and lets each dissipate independently after peak strength", () => {
  const strong = windOf({ ...layer, swirl: 100, swirlMin: 100 }, 960, 540, 42);
  const peak = currentAt(strong, 3, 0);
  const [a, b] = peak.rolls;
  const [laterA, laterB] = currentAt(strong, 4.5, 0).rolls;

  assert.ok(a && b && laterA && laterB);
  assert.equal(Math.abs(a.spin), Math.min(520, peak.radius * 2.3));
  assert.ok(a.invReach < a.invRadius && b.invReach < b.invRadius);
  assert.ok(laterA.invReach < a.invReach && laterB.invReach < b.invReach);
  assert.ok(laterA.spin / a.spin < 0.5 && laterB.spin / b.spin < 0.5);
  assert.ok(Math.abs(laterA.spin / a.spin - laterB.spin / b.spin) > 0.01);
});

it("leaves mild rolls circular", () => {
  const mild = windOf({ ...layer, swirl: 20, swirlMin: 20 }, 960, 540, 42);
  const first = currentAt(mild, 3, 0).rolls[0];
  assert.ok(first);
  assert.equal(first.invReach, first.invRadius);
});

it("keeps drifting rolls within the fog sampling limits", () => {
  const strong = windOf({ ...layer, swirl: 100, swirlMin: 100 }, 1920, 1080, 42);
  for (let i = -4; i <= 18; i++) {
    const { start, period } = currentAt(strong, 0, i);
    for (const age of [0.1, 0.5, 0.9, 0.999]) {
      const c = currentAt(strong, start + period * age, i);
      for (const roll of c.rolls) {
        assert.ok(Math.abs(roll.x - c.x) + 1 / roll.invReach <= 2.5 * c.reach);
        assert.ok(Math.abs(roll.y - c.y) + 1 / roll.invRadius <= 2.5 * c.radius);
        assert.ok(1 / roll.invRadius >= minRollRadius(strong) - 1e-8);
      }
    }
  }
});
