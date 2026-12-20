import assert from "node:assert/strict";
import { it } from "node:test";
import { readNavigation } from "./navigation.js";

const fields = {
  sidebar: "inspector",
  "screen:group:Appearance": "open",
  "screen:menu:Color 1": "open",
};
const snapshot = JSON.stringify({ scope: "widget-a", fields });

it("keeps navigation order for the same editor and decoration", () => {
  assert.deepEqual([...readNavigation(snapshot, "widget-a")], Object.entries(fields));
});

it("ignores a screen opened in another document", () => {
  assert.equal(readNavigation(snapshot, "widget-b").size, 0);
});

it("ignores malformed navigation data", () => {
  assert.equal(readNavigation("{", "widget-a").size, 0);
});
