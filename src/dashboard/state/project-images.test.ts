import assert from "node:assert/strict";
import { it } from "node:test";
import { styleFor } from "../../shared/scene.js";
import { imageId, replaceInlineImages } from "./project-images.js";

it("identifies images by bytes across uploads and migrated records", async () => {
  const first = await imageId(new Blob(["one"], { type: "image/png" }));

  assert.equal(first, await imageId(new Blob(["one"])));
  assert.notEqual(first, await imageId(new Blob(["two"])));
});

it("migrates image references in shapes, weather and section order", () => {
  const style = styleFor("lights");
  const image = "data:image/png;base64,AA==";
  const url = "https://example.com/image.png";
  const section = { assets: [image, url], poolOrder: ["s:star", `a:${image}`, `a:${url}`] };

  style.effect.asset = image;
  style.effect.segmentOverrides = { 0: section };
  style.weather.assets = [image];

  replaceInlineImages({ items: [], styles: { lights: style } }, new Map([[image, "img-1"]]));

  assert.equal(style.effect.asset, "img-1");
  assert.deepEqual(style.weather.assets, ["img-1"]);
  assert.deepEqual(section.assets, ["img-1", url]);
  assert.deepEqual(section.poolOrder, ["s:star", "a:img-1", `a:${url}`]);
});
