import assert from "node:assert/strict";
import { it } from "node:test";
import { imageId } from "./project-images.js";

it("identifies images by bytes across uploads", async () => {
  const first = await imageId(new Blob(["one"], { type: "image/png" }));

  assert.equal(first, await imageId(new Blob(["one"])));
  assert.notEqual(first, await imageId(new Blob(["two"])));
});
