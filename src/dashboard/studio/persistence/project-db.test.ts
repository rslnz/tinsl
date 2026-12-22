import assert from "node:assert/strict";
import { it } from "node:test";
import { UnsupportedDecorations } from "../../../shared/decoration-format.js";
import { checkReplacement } from "./project-db.js";

it("allows an unmarked project but protects newer widget data", () => {
  checkReplacement({ project: { schemaVersion: undefined } });
  assert.throws(
    () => checkReplacement({ document: { project: { schemaVersion: 2 } } }),
    UnsupportedDecorations,
  );
});
it("protects a draft that contains a removed texture material", () => {
  const project = {
    styles: { x: { kind: "textures", effect: { textures: { profile: "water" } } } },
  };
  assert.throws(() => checkReplacement({ project }), /water/);
});
