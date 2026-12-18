import assert from "node:assert/strict";
import { it } from "node:test";
import { isWidgetPathname, normalizeWidgetUrl, widgetPath } from "./routes.js";

it("builds widget paths for root and subpath deployments", () => {
  assert.equal(widgetPath("/"), "/w/");
  assert.equal(widgetPath("/tinsl/"), "/tinsl/w/");
  assert.equal(widgetPath("/tinsl"), "/tinsl/w/");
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

it("normalizes only legacy live URLs from the current site and base", () => {
  const origin = "https://example.org";
  const normalize = (url: string) => normalizeWidgetUrl(url, origin, "/tinsl/");
  const hash = "#live=test&key=abc_-";
  const current = `${origin}/tinsl/w/${hash}`;
  assert.equal(normalize(`${origin}/tinsl/w${hash}`), current);
  for (const url of [
    current,
    `https://other.org/tinsl/w${hash}`,
    `${origin}/w${hash}`,
    `${origin}/tinsl/w?test${hash}`,
  ]) {
    assert.equal(normalize(url), url);
  }
});
