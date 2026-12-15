import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { autoFramePads } from "./frame-padding.js";
import { curveLength } from "./geometry.js";
import {
  editLightSection,
  lightMountLength,
  lightSectionParams,
  resetLightFields,
  resolveLightMounting,
  sectionLightMounting,
} from "./light-mounting.js";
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
  it("adds overflow space above a line of upward strands", () => {
    const track = createTrack("path");

    track.points = [
      [0.2, 0.08],
      [0.8, 0.08],
    ];

    track.effects = [
      { ...createEffect("garland"), mounting: "hanging", mountDirection: "up", mountLength: 20 },
    ];

    const [top, , bottom] = autoFramePads({ tracks: [track] }, 1280, 720);

    assert.ok(top > 0);
    assert.equal(bottom, 0);
  });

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

describe("light mounting", () => {
  it("keeps local mounting independent when the path type matches", () => {
    const base = {
      mounting: "hanging",
      mountLength: 25,
      fringeBulbs: 7,
      fringeMix: "bulb",
      fringeAlign: "flat",
      size: 36,
    } as const;
    const local = editLightSection({ mountLength: 40 }, { mounting: "hanging" });
    const result = lightSectionParams(base, local);

    assert.equal(result.mountLength, 40);
    assert.equal(result.fringeBulbs, 4);
    assert.equal(result.fringeMix, "strand");
    assert.equal(result.fringeAlign, "sag");
    assert.equal(result.size, 36);
  });

  it("resets the whole mounting block without changing orientation or appearance", () => {
    const local = {
      mounting: "hanging",
      mountDirection: "up",
      mountLength: 40,
      strandWidth: 3,
      fringePct: 20,
      fringeLen: 100,
      fringeBulbs: 7,
      fringeMix: "bulb",
      fringeAlign: "flat",
      bulbOrientation: "up",
      glow: 0,
    } as const;

    assert.deepEqual(resetLightFields(local, ["mounting"]), { bulbOrientation: "up", glow: 0 });
  });

  it("resets only one field while the type is inherited", () => {
    const local = resetLightFields({ mountLength: 40, fringeBulbs: 2 }, ["mountLength"]);

    assert.deepEqual(lightSectionParams({ mounting: "hanging", mountLength: 25 }, local), {
      mounting: "hanging",
      mountLength: 25,
      fringeBulbs: 2,
    });
  });

  it("restores local settings after switching temporarily to wire", () => {
    const wire = editLightSection(
      { mounting: "hanging", mountLength: 40, fringeBulbs: 6 },
      { mounting: "wire" },
    );
    const result = editLightSection(wire, { mounting: "hanging" });

    assert.deepEqual(result, { mounting: "hanging", mountLength: 40, fringeBulbs: 6 });
  });

  it("preserves old hanging sections and lets new section lengths inherit the mounting type", () => {
    const legacy = { fringePct: 24 };

    assert.equal(resolveLightMounting(legacy), "hanging");
    assert.equal(sectionLightMounting("hanging", { fringePct: 0 }), "wire");

    const base = { mounting: "hanging", mountDirection: "up", mountLength: 12 } as const;
    const section = { mountLength: 8 };
    const mounting = sectionLightMounting(base.mounting, section);

    assert.equal(mounting, "hanging");
    assert.equal(lightMountLength(lightSectionParams(base, section), mounting, 20, 1012), 80);

    assert.deepEqual(editLightSection(legacy, { mounting: "hanging" }), {
      mounting: "hanging",
      mountLength: 24,
    });
  });
});
