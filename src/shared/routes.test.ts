import assert from "node:assert/strict";
import { it } from "node:test";
import { isWidgetPathname, widgetPath } from "./routes.js";

it("builds widget paths for root and subpath deployments", () => {
  assert.equal(widgetPath("/"), "/w");
  assert.equal(widgetPath("/tinsl/"), "/tinsl/w");
  assert.equal(widgetPath("/tinsl"), "/tinsl/w");
});

it("matches widget routes only under the active base path", () => {
  assert.equal(isWidgetPathname("/w", "/"), true);
  assert.equal(isWidgetPathname("/w/live", "/"), true);
  assert.equal(isWidgetPathname("/widget", "/"), false);

  assert.equal(isWidgetPathname("/tinsl/w", "/tinsl/"), true);
  assert.equal(isWidgetPathname("/tinsl/w/", "/tinsl/"), true);
  assert.equal(isWidgetPathname("/tinsl/", "/tinsl/"), false);
  assert.equal(isWidgetPathname("/w", "/tinsl/"), false);
});
