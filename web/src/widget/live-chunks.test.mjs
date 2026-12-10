import assert from "node:assert/strict";
import { it } from "node:test";
import { LiveChunks } from "./live-chunks.ts";

it("assembles out-of-order parts once and ignores duplicates", () => {
  const chunks = new LiveChunks();
  const base = { id: "widget", iv: "AAAAAAAAAAAAAAAA", transfer: "one", total: 2 };
  assert.equal(chunks.accept({ ...base, index: 1, data: "AAAAAAAAAA==" }), null);
  assert.equal(chunks.accept({ ...base, index: 1, data: "AAAAAAAAAA==" }), null);
  assert.deepEqual(chunks.accept({ ...base, index: 0, data: "AAAAAAAAAAAA" }), {
    id: "widget",
    iv: "AAAAAAAAAAAAAAAA",
    ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==",
  });
});

it("accepts a new transfer when previous transfers are incomplete", () => {
  const chunks = new LiveChunks();
  const base = { id: "widget", iv: "AAAAAAAAAAAAAAAA", total: 2 };
  for (const transfer of ["one", "two", "three", "four"]) {
    chunks.accept({ ...base, transfer, index: 0, data: "AAAAAAAAAAAA" });
  }

  chunks.accept({ ...base, transfer: "five", index: 0, data: "AAAAAAAAAAAA" });
  assert.ok(chunks.accept({ ...base, transfer: "five", index: 1, data: "AAAAAAAAAA==" }));
});
