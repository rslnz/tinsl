import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { curveLength } from "../geometry/geometry.js";
import { collectWidgetUrls, localAssetIds } from "./codec.js";
import { autoFramePads } from "./frame-padding.js";
import {
  editLightSection,
  lightMountLength,
  lightSectionParams,
  resetLightFields,
  sectionLightMounting,
} from "./light-mounting.js";
import {
  type CanvasWidget,
  createAtmosphereLayer,
  createEffect,
  type DecorTrack,
} from "./schema.js";

function pathTrack(id: string, effects = [createEffect("garland", true)]): DecorTrack {
  return { id, kind: "path", visible: true, effects };
}

describe("widget-codec", () => {
  it("separates local asset ids from external URLs across layers", () => {
    const back = createAtmosphereLayer("back");
    back.assets = ["local-flake", "https://example.com/flake.png"];

    const garland = createEffect("garland", true);
    garland.assets = ["local-bulb", "https://example.com/bulb.png"];

    const canvas: CanvasWidget = {
      id: "canvas",
      type: "canvas",
      layers: [back, pathTrack("line", [garland])],
    };

    assert.deepEqual(localAssetIds(canvas), ["local-flake", "local-bulb"]);
    assert.deepEqual(collectWidgetUrls(canvas), [
      "https://example.com/flake.png",
      "https://example.com/bulb.png",
    ]);
  });
});

describe("geometry", () => {
  it("adds overflow space above a line of upward strands", () => {
    const track = pathTrack("line", []);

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

  it("pads point tinsel equally on both axes", () => {
    const track = pathTrack("pom", [createEffect("tinsel")]);
    track.points = [[0, 0]];
    const [top, , , left] = autoFramePads({ tracks: [track] }, 1280, 720);
    assert.ok(top > 0);
    assert.equal(left, top);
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

    const track = pathTrack("frame", [createEffect("garland", true)]);
    track.closed = true;
    track.points = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];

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

  it("lets new section lengths inherit the mounting type", () => {
    const base = { mounting: "hanging", mountDirection: "up", mountLength: 12 } as const;
    const section = { mountLength: 8 };
    const mounting = sectionLightMounting(base.mounting, section);

    assert.equal(mounting, "hanging");
    assert.equal(lightMountLength(lightSectionParams(base, section), mounting, 20, 1012), 80);
  });
});
