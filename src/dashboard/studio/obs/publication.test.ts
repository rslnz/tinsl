import assert from "node:assert/strict";
import { it } from "node:test";
import { batchesFor, batchKey } from "../../../shared/scene/output.js";
import { place, screen, styleFor } from "../../../shared/scene/scene.js";
import { requireExisting } from "./channels.js";
import { planPublication } from "./publication.js";

const first = place("snow", 0, screen, "a");
const second = { ...first, id: "b", style: "b", target: { ...screen, id: "area", uid: "other" } };
const channels = [first, second].map((item) => ({
  key: `prefix${batchKey(item)}`,
  binding: { id: item.id, key: "test", inputName: item.id, revision: 1 },
}));
const style = styleFor("snow");
const current = { project: { items: [first], styles: { a: style } }, hidden: false };
const back = { ...first, layerAnchor: "background", level: 1 };

it("never prunes a channel absent from the confirmed output when editing its neighbor", () => {
  const next = { ...current, project: { ...current.project, items: [{ ...first, name: "new" }] } };
  const plan = planPublication("prefix", channels, next, current);
  assert.deepEqual(plan.removed, []);
  assert.equal(plan.changes[0]?.channel, channels[0]);
});

it("clearing a partial scene removes only its confirmed channels", () => {
  assert.deepEqual(planPublication("prefix", channels, undefined, current).removed, [channels[0]]);
  assert.deepEqual(planPublication("prefix", channels).removed, []);
});

it("moves an entire layer using the original source", () => {
  const next = { ...current, project: { ...current.project, items: [back] } };
  const plan = planPublication("prefix", channels, next, current);
  assert.deepEqual(plan.removed, []);
  assert.equal(plan.changes[0]?.channel, channels[0]);
  assert.ok(plan.changes[0]?.move);
});

it("inherits visibility when splitting a manually disabled source", () => {
  const two = { ...first, id: "c" };
  const previous = { hidden: true, project: { ...current.project, items: [first, two] } };
  const next = { ...previous, project: { ...previous.project, items: [back, two] } };
  const plan = planPublication("prefix", channels, next, previous);
  const split = plan.changes.find((entry) => entry.batch.key === batchKey(back));
  assert.ok(split);
  assert.equal(split.enabled, false);
  assert.equal(split.channel, undefined);
  assert.deepEqual(plan.removed, []);
});

it("skips creating OBS channels for unpublished hidden batches and allows them in requireExisting", () => {
  const project = {
    items: [first, second],
    styles: { a: style, b: style },
    hiddenSources: ["0:other"],
  };
  const active = channels.slice(0, 1);

  const plan = planPublication("prefix", active, { project, hidden: false }, current);

  assert.equal(
    plan.changes.some((entry) => entry.batch.key === batchKey(second)),
    false,
  );
  assert.doesNotThrow(() => requireExisting(active, "prefix", batchesFor(project)));
});
