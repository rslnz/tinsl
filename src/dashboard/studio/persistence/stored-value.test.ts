import assert from "node:assert/strict";
import { it } from "node:test";
import { sameStoredValue } from "./stored-value.js";

it("compares the bytes of same-sized attachments before deleting an unknown record", async () => {
  const original = { extra: new Blob(["abc"]) };
  assert.ok(await sameStoredValue(original, structuredClone(original)));
  assert.ok(!(await sameStoredValue(original, { extra: new Blob(["abd"]) })));
});

it("preserves fields and binary changes that JSON would discard", async () => {
  const value = { extra: new Map([["values", new Uint8Array([1, 2])]]) };
  const updated = structuredClone(value);
  updated.extra.set("values", new Uint8Array([1, 3]));
  assert.ok(!(await sameStoredValue(value, updated)));
  assert.ok(!(await sameStoredValue({ missing: undefined }, {})));
});

it("recognizes cloned dates, expressions and errors in unsupported records", async () => {
  const data = { date: new Date(NaN), pattern: /a/gi, error: new Error("test", { cause: 1 }) };
  assert.ok(await sameStoredValue(data, structuredClone(data)));
  assert.ok(!(await sameStoredValue(data, { ...data, pattern: /a/g })));
});

it("protects the backing bytes of a stored subarray outside the visible range", async () => {
  const view = new Uint8Array([1, 2, 3]).subarray(1);
  const changed = structuredClone(view);
  new Uint8Array(changed.buffer)[0] = 2;
  assert.ok(!(await sameStoredValue(view, changed)));
});

it("distinguishes shared references from independent clones in cyclic data", async () => {
  const one: { self?: object } = {};
  one.self = one;
  const pair = [one, one];
  const separate = [one, structuredClone(one)];
  assert.ok(await sameStoredValue(pair, structuredClone(pair)));
  assert.ok(!(await sameStoredValue(separate, structuredClone(pair))));
});
