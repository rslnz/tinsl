import assert from "node:assert/strict";
import { it } from "node:test";
import type { ObsClient } from "./obs-client.js";
import { attachSource, sceneNamesInDisplayOrder } from "./obs-sources.js";

function fakeClient(impl: Pick<ObsClient, "inputWasRemoved" | "request">): ObsClient {
  return impl as ObsClient;
}

it("creates a fresh OBS input when its previous name still appears in the inventory after removal", async () => {
  const origin = "http://localhost";
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { value: { origin }, configurable: true });
  try {
    const binding = { id: "widget-id", key: "key", revision: 0 };
    const old = "tinsl Decor widget-i";
    const calls: [string, Record<string, unknown> | undefined][] = [];
    const client = fakeClient({
      inputWasRemoved: (name) => name === old,
      async request(type, data) {
        calls.push([type, data]);
        if (type === "GetInputList") return { inputs: [{ inputName: old, inputUuid: "removed" }] };
        return {};
      },
    });

    const result = await attachSource(client, binding, "Decor", "Scene", 800, 600);
    assert.deepEqual(result, { inputName: `${old} (2)`, added: true });
    assert.deepEqual(
      calls.map(([type]) => type),
      ["GetInputList", "CreateInput"],
    );
    const settings = calls[1]?.[1]?.inputSettings as Record<string, unknown> | undefined;
    assert.equal(settings?.url, `${origin}/w#live=widget-id&key=key`);
  } finally {
    if (previousLocation) Object.defineProperty(globalThis, "location", previousLocation);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

it("reports an existing scene item without adding a duplicate", async () => {
  const origin = "http://localhost";
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { value: { origin }, configurable: true });
  try {
    const binding = { id: "widget-id", key: "key", revision: 0 };
    const sourceName = "tinsl Decor";
    const calls: string[] = [];
    const client = fakeClient({
      inputWasRemoved: () => false,
      async request(type) {
        calls.push(type);
        if (type === "GetInputList") return { inputs: [{ inputName: sourceName }] };
        if (type === "GetInputSettings") {
          return { inputSettings: { url: `${origin}/w#live=widget-id&key=key` } };
        }

        return { sceneItems: [{ sourceName }] };
      },
    });

    const result = await attachSource(client, binding, "Decor", "Scene", 800, 600);
    assert.deepEqual(result, { inputName: sourceName, added: false });
    assert.deepEqual(calls, ["GetInputList", "GetInputSettings", "GetSceneItemList"]);
  } finally {
    if (previousLocation) Object.defineProperty(globalThis, "location", previousLocation);
    else Reflect.deleteProperty(globalThis, "location");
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
