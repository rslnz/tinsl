import assert from "node:assert/strict";
import { it } from "node:test";
import type { ObsClient } from "./client.js";
import type { ObsRequest } from "./protocol.js";
import { attachSource, listBrowserInputs, sceneNamesInDisplayOrder } from "./sources.js";

function fakeClient(impl: {
  inputWasRemoved: ObsClient["inputWasRemoved"];
  request: (type: ObsRequest, data?: Record<string, unknown>) => Promise<unknown>;
}): ObsClient {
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
    assert.equal(calls[1]?.[1]?.sceneItemEnabled, true);
    const settings = calls[1]?.[1]?.inputSettings as Record<string, unknown> | undefined;
    assert.equal(settings?.url, `${origin}/w/#live=widget-id&key=key`);
  } finally {
    if (previousLocation) Object.defineProperty(globalThis, "location", previousLocation);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

it("reuses a disabled scene item without changing its visibility", async () => {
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

        return { sceneItems: [{ sourceName, sceneItemEnabled: false }] };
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

it("rejects an incomplete input list before creating a potentially duplicate source", async () => {
  const client = fakeClient({
    inputWasRemoved: () => false,
    async request(type) {
      if (type === "GetInputList") return { inputs: [{ inputName: "Existing" }] };
      throw Error("Connection lost");
    },
  });
  await assert.rejects(listBrowserInputs(client, true), /verify OBS browser inputs/);
});

it("keeps listing the other browser inputs when one source cannot be read", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    value: { origin: "http://localhost" },
    configurable: true,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else Reflect.deleteProperty(globalThis, "location");
  });

  const client = fakeClient({
    inputWasRemoved: () => false,
    async request(type, data) {
      if (type === "GetInputList")
        return { inputs: [{ inputName: "Chat" }, { inputName: "Overlay" }] };
      if (data?.inputName === "Chat") throw Error("No longer available");
      return { inputSettings: { url: "https://example.org/overlay" } };
    },
  });
  assert.deepEqual(await listBrowserInputs(client), [
    { name: "Chat", url: "" },
    { name: "Overlay", url: "https://example.org/overlay" },
  ]);
});

it("refuses to choose between two browser inputs with the same widget URL", async (t) => {
  const origin = "http://localhost";
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", { value: { origin }, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "location", previous);
    else Reflect.deleteProperty(globalThis, "location");
  });

  const binding = { id: "widget-id", key: "key", revision: 0 };
  const url = `${origin}/w/#live=widget-id&key=key`;
  const client = fakeClient({
    inputWasRemoved: () => false,
    async request(type) {
      if (type === "GetInputList")
        return { inputs: [{ inputName: "Left" }, { inputName: "Right" }] };
      return { inputSettings: { url } };
    },
  });

  await assert.rejects(
    attachSource(client, binding, "Decor", "Scene", 800, 600),
    /Multiple OBS sources/,
  );
});
