import assert from "node:assert/strict";
import { it } from "node:test";
import { attachSource, sceneNamesInDisplayOrder, visibleSceneNames } from "./obs-sources.ts";

it("creates a fresh OBS input when its previous name still appears in the inventory after removal", async () => {
  const origin = "http://localhost";
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { value: { origin }, configurable: true });
  try {
    const binding = { id: "widget-id", key: "key", revision: 0 };
    const old = "tinsl Decor widget-i";
    const calls = [];
    const client = {
      inputWasRemoved: (name) => name === old,
      request(type, data) {
        calls.push([type, data]);
        if (type === "GetInputList") return { inputs: [{ inputName: old, inputUuid: "removed" }] };
        return {};
      },
    };

    const result = await attachSource(client, binding, "Decor", "Scene", 800, 600);
    assert.deepEqual(result, { inputName: `${old} (2)`, added: true });
    assert.deepEqual(
      calls.map(([type]) => type),
      ["GetInputList", "CreateInput"],
    );
    assert.equal(calls[1][1].inputSettings.url, `${origin}/w#live=widget-id&key=key`);
  } finally {
    if (previousLocation) Object.defineProperty(globalThis, "location", previousLocation);
    else delete globalThis.location;
  }
});

it("reports an existing scene item without adding a duplicate", async () => {
  const origin = "http://localhost";
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { value: { origin }, configurable: true });
  try {
    const binding = { id: "widget-id", key: "key", revision: 0 };
    const sourceName = "tinsl Decor";
    const calls = [];
    const client = {
      inputWasRemoved: () => false,
      request(type) {
        calls.push(type);
        if (type === "GetInputList") return { inputs: [{ inputName: sourceName }] };
        if (type === "GetInputSettings") {
          return { inputSettings: { url: `${origin}/w#live=widget-id&key=key` } };
        }

        return { sceneItems: [{ sourceName }] };
      },
    };

    const result = await attachSource(client, binding, "Decor", "Scene", 800, 600);
    assert.deepEqual(result, { inputName: sourceName, added: false });
    assert.deepEqual(calls, ["GetInputList", "GetInputSettings", "GetSceneItemList"]);
  } finally {
    if (previousLocation) Object.defineProperty(globalThis, "location", previousLocation);
    else delete globalThis.location;
  }
});

it("restores the order shown in OBS from scene indices", () => {
  assert.deepEqual(
    sceneNamesInDisplayOrder([
      { sceneName: "Break", sceneIndex: 0 },
      { sceneName: "Game", sceneIndex: 2 },
      { sceneName: "Camera", sceneIndex: 1 },
    ]),
    ["Game", "Camera", "Break"],
  );
});

it("preserves response order when scene indices are unavailable", () => {
  assert.deepEqual(
    sceneNamesInDisplayOrder([
      { sceneName: "Game" },
      { sceneName: "Break" },
      { sceneName: "Camera" },
    ]),
    ["Game", "Break", "Camera"],
  );
});

it("pins the live scene only if it matches the search and preserves the other matches", () => {
  const scenes = ["Game 2", "Camera", "Game 1", "Game live"];
  assert.deepEqual(visibleSceneNames(scenes, "Game live", " GAME "), [
    "Game live",
    "Game 2",
    "Game 1",
  ]);
  assert.deepEqual(visibleSceneNames(scenes, "Camera", "game"), ["Game 2", "Game 1", "Game live"]);
});
