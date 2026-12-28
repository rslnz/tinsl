import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isLiveWidgetChunk,
  isLiveWidgetEnvelope,
  isLiveWidgetSnapshot,
  LIVE_CHUNK_SIZE,
  LIVE_MAX_CHUNKS,
  LIVE_WIDGET_VERSION,
  readLiveWidget,
} from "./live.js";

const snapshot = {
  version: LIVE_WIDGET_VERSION,
  id: "widget-id",
  revision: 1,
  widget: { id: "canvas", type: "canvas", layers: [] },
};

describe("live widget snapshot", () => {
  it("accepts a valid snapshot", () => {
    assert.equal(isLiveWidgetSnapshot(snapshot), true);
  });

  it("rejects invalid versions, identifiers, revisions, and widgets", () => {
    for (const value of [
      null,
      { ...snapshot, version: 2 },
      { ...snapshot, id: "" },
      { ...snapshot, revision: -1 },
      { ...snapshot, revision: 1.5 },
      { ...snapshot, widget: {} },
      { ...snapshot, images: { image: 42 } },
    ]) {
      assert.equal(isLiveWidgetSnapshot(value), false);
    }
  });
});

describe("live widget envelope", () => {
  it("rejects malformed encrypted event data", () => {
    const valid = {
      id: "widget-id",
      iv: "AAAAAAAAAAAAAAAA",
      ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==",
    };
    assert.equal(isLiveWidgetEnvelope(valid), true);
    assert.equal(isLiveWidgetEnvelope({ ...valid, iv: "bad" }), false);
    assert.equal(isLiveWidgetEnvelope({ ...valid, ciphertext: "!invalid" }), false);
  });
});

describe("live widget chunk", () => {
  const chunk = {
    id: "widget-id",
    transfer: "x".repeat(64),
    iv: "AAAAAAAAAAAAAAAA",
    index: LIVE_MAX_CHUNKS - 1,
    total: LIVE_MAX_CHUNKS,
    data: "A".repeat(LIVE_CHUNK_SIZE),
  };

  it("accepts a chunk at the size and index limits", () => {
    assert.equal(isLiveWidgetChunk(chunk), true);
  });

  it("rejects chunks outside the allowed ranges", () => {
    for (const patch of [
      { transfer: "" },
      { transfer: "x".repeat(65) },
      { total: 0, index: 0 },
      { total: LIVE_MAX_CHUNKS + 1 },
      { index: -1 },
      { index: chunk.total },
      { index: 0.5 },
      { data: "" },
      { data: "A".repeat(LIVE_CHUNK_SIZE + 1) },
    ]) {
      assert.equal(isLiveWidgetChunk({ ...chunk, ...patch }), false);
    }
  });
});

it("keeps the live transport version independent of the widget schema", () => {
  const live = (schemaVersion: number) => ({
    ...snapshot,
    widget: { ...snapshot.widget, schemaVersion },
  });
  assert.deepEqual(readLiveWidget(live(1), snapshot.id), live(2));
  assert.equal(readLiveWidget(live(1), "other"), null);
  assert.ok(isLiveWidgetSnapshot(live(2)));
  assert.equal(readLiveWidget(live(3), snapshot.id), null);
});
