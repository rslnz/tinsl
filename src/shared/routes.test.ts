import assert from "node:assert/strict";
import { it } from "node:test";
import { isWidgetPathname, normalizeWidgetUrl, widgetOrigin, widgetPath } from "./routes.js";

it("builds widget paths for root and subpath deployments", () => {
  assert.equal(widgetPath("/"), "/w/");
  assert.equal(widgetPath("/tinsl/"), "/tinsl/w/");
  assert.equal(widgetPath("/tinsl"), "/tinsl/w/");
});

it("recognizes only OBS paths with and without a trailing slash under the active base", () => {
  assert.equal(isWidgetPathname("/w", "/"), true);
  assert.equal(isWidgetPathname("/w/live", "/"), false);
  assert.equal(isWidgetPathname("/widget", "/"), false);

  assert.equal(isWidgetPathname("/tinsl/w", "/tinsl/"), true);
  assert.equal(isWidgetPathname("/tinsl/w/", "/tinsl/"), true);
  assert.equal(isWidgetPathname("/tinsl/", "/tinsl/"), false);
  assert.equal(isWidgetPathname("/w", "/tinsl/"), false);
});

it("normalizes only slashless live URLs from the current site and base", () => {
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

it("uses hosted live widgets for local docks and respects the origin of web docks", () => {
  assert.equal(widgetOrigin({ protocol: "file:", origin: "null" }), "https://rslnz.github.io");
  assert.equal(widgetOrigin({ protocol: "http:", origin: "http://localhost" }), "http://localhost");
});
