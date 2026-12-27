import assert from "node:assert/strict";
import { it } from "node:test";
import { spriteKey } from "./sprite-key.js";

it("separates imported shapes and colors containing the key delimiter", () => {
  assert.notEqual(
    spriteKey("classic|24|red", 24, "#00ff00", 60),
    spriteKey("classic", 24, "red|24|#00ff00", 60),
  );
});
