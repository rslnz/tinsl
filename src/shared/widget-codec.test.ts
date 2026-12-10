import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { autoFramePads, curveLength } from "./geometry.js";
import {
  collectWidgetUrls,
  decodeWidgetParam,
  encodeWidgetUrl,
  localAssetIds,
} from "./widget-codec.js";
import {
  type CanvasWidget,
  createAtmosphereLayer,
  createEffect,
  createTrack,
  type DecorWidget,
} from "./widget-schema.js";

describe("widget-codec", () => {
  it("round-trips decor widget while stripping hidden items and local assets", () => {
    const visibleTrack = createTrack("path", "Top");
    const visibleEff = createEffect("garland", true);
    visibleEff.assets = ["local-id-1", "https://example.com/bulb.png"];
    const hiddenEff = createEffect("cap", false);
    visibleTrack.effects = [visibleEff, hiddenEff];

    const hiddenTrack = createTrack("edges", "Hidden");
    hiddenTrack.visible = false;

    const widget: DecorWidget = {
      id: "decor",
      type: "decor",
      tracks: [visibleTrack, hiddenTrack],
    };

    assert.deepEqual(localAssetIds(widget), ["local-id-1"]);
    assert.deepEqual(collectWidgetUrls(widget), ["https://example.com/bulb.png"]);

    const encoded = encodeWidgetUrl(widget, [12, 16, 20, 16]);
    const decoded = decodeWidgetParam(`#w=${encoded}`, "");
    assert.ok(decoded && decoded.type === "decor");
    assert.deepEqual(decoded.pads, [12, 16, 20, 16]);
    assert.equal(decoded.tracks.length, 1);
    assert.equal(decoded.tracks[0]?.effects.length, 1);
    assert.deepEqual(decoded.tracks[0]?.effects[0]?.assets, ["https://example.com/bulb.png"]);
  });

  it("returns null for missing or malformed widget params", () => {
    assert.equal(decodeWidgetParam("", ""), null);
    assert.equal(decodeWidgetParam("#w=not-valid-base64!!!", ""), null);
  });

  it("preserves the visible layer order and strips local particle images from links", () => {
    const back = createAtmosphereLayer("back");
    back.assets = ["local-flake", "https://example.com/flake.png"];
    const line = createTrack("path");
    const hidden = { ...createAtmosphereLayer("hidden"), visible: false };
    const front = createAtmosphereLayer("front");
    const canvas: CanvasWidget = {
      id: "canvas",
      type: "canvas",
      layers: [back, line, hidden, front],
    };

    assert.deepEqual(localAssetIds(canvas), ["local-flake"]);
    assert.deepEqual(collectWidgetUrls(canvas), ["https://example.com/flake.png"]);
    const decoded = decodeWidgetParam(`#w=${encodeWidgetUrl(canvas)}`, "");
    assert.equal(decoded?.type, "canvas");
    assert.deepEqual(
      decoded?.layers.map(({ id }) => id),
      ["back", line.id, "front"],
    );
    assert.deepEqual(localAssetIds(decoded), []);
  });
});

describe("geometry", () => {
  it("computes polyline length and non-negative auto frame pads", () => {
    assert.equal(
      curveLength([
        [0, 0],
        [3, 4],
        [3, 14],
      ]),
      15,
    );

    const track = createTrack("edges", "Frame");
    track.effects = [createEffect("garland", true)];
    const pads = autoFramePads({ tracks: [track] }, 1280, 720);
    assert.equal(pads.length, 4);
    assert.ok(pads.every((p) => Number.isFinite(p) && p >= 0));
  });
});
