import assert from "node:assert/strict";
import { it } from "node:test";
import { durationAt, parseDuration, speedPosition, timeAt, timePosition } from "./log-scale.js";

it("gives equal width to each tenfold change in duration", () => {
  const pos = (seconds: number) => speedPosition(seconds, 0.1, 30);
  assert.ok(Math.abs(pos(0.1) - pos(1) - (pos(1) - pos(10))) < 1e-8);
  assert.ok(pos(0.1) - pos(1) > 40);
});

it("keeps fast durations editable and cannot reach zero", () => {
  assert.equal(durationAt(0, 0.1, 30), 30);
  assert.equal(durationAt(99, 0.1, 30), 0.11);
  assert.equal(durationAt(100, 0.1, 30), 0.1);
  assert.equal(durationAt(speedPosition(0.32, 0.1, 30), 0.1, 30), 0.32);
});

it("clamps durations before taking the logarithm", () => {
  assert.equal(speedPosition(0, 0.1, 30), 100);
  assert.equal(speedPosition(60, 0.1, 30), 0);
});

it("accepts wind durations as seconds or minutes and seconds", () => {
  assert.equal(parseDuration("20m"), 1200);
  assert.equal(parseDuration("2m 5s"), 125);
  assert.equal(parseDuration("0"), 0);
  assert.ok(Number.isNaN(parseDuration("5ms")));
});

it("steps from seconds to whole minutes at one minute", () => {
  assert.deepEqual([0, 59, 60, 61, 119].map(timeAt), [0, 59, 60, 120, 3600]);
  for (let i = 0; i <= 119; i++) assert.equal(timePosition(timeAt(i)), i);
  assert.equal(timePosition(135), 61);
});
