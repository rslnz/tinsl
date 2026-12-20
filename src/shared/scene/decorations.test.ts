import assert from "node:assert/strict";
import { it } from "node:test";
import { standaloneFrame } from "../widget/standalone-frame.js";
import { place, screen, styleFor } from "./scene.js";

const size = { width: 1280, height: 720 };
it("expands the export for parallel neon lines", () => {
  const item = { ...place("neon", 0, screen, "a"), offset: 0 };
  const style = styleFor("neon");
  const neon = style.effect.neon;
  assert.ok(neon);
  const pads = () => standaloneFrame(size, [item], { a: style }).pads;
  const single = pads();
  neon.strips = 4;
  assert.ok(pads().every((n, i) => n > (single[i] ?? 0)));
});
