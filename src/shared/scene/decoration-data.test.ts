import assert from "node:assert/strict";
import { it } from "node:test";
import { checkProjectFormat } from "./decoration-data.js";

it("identifies an unavailable texture material instead of substituting a default", () => {
  assert.throws(
    () =>
      checkProjectFormat({
        styles: { a: { kind: "textures", effect: { textures: { profile: "droplets" } } } },
      }),
    /droplets/,
  );
});
