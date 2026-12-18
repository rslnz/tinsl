import assert from "node:assert/strict";
import { after, it } from "node:test";
import { requestObsNetworkAccess } from "./network.js";

interface ProbeOptions {
  targetAddressSpace?: string;
  mode?: string;
}

class FakePermission extends EventTarget {
  state: PermissionState = "prompt";
}

const originalWindow = globalThis.window;
const originalRequest = globalThis.Request;
const originalFetch = globalThis.fetch;
const calls: { url: string; options: ProbeOptions }[] = [];

Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { location: { protocol: "https:" } },
});
Object.defineProperty(globalThis, "Request", {
  configurable: true,
  value: class FakeRequest {},
});
Object.defineProperty(globalThis.Request.prototype, "targetAddressSpace", {
  configurable: true,
  value: "",
});
globalThis.fetch = async (input, options) => {
  const url = input instanceof URL ? input.href : String(input);
  calls.push({ url, options: (options ?? {}) as ProbeOptions });
  throw new TypeError("OBS does not serve HTTP");
};

after(() => {
  Object.defineProperty(globalThis, "window", { configurable: true, value: originalWindow });
  Object.defineProperty(globalThis, "Request", { configurable: true, value: originalRequest });
  globalThis.fetch = originalFetch;
});

it("probes loopback and local OBS addresses before connecting", async () => {
  await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455"));
  await requestObsNetworkAccess(new URL("ws://192.168.1.20:4455"));
  await requestObsNetworkAccess(new URL("wss://localhost:4455"));
  assert.deepEqual(
    calls.map((call) => call.options.targetAddressSpace),
    ["loopback", "local", "loopback"],
  );
  assert.equal(calls[0]?.url, "http://127.0.0.1:4455/");
  assert.equal(calls[2]?.url, "https://localhost:4455/");
  assert.equal(calls[0]?.options.mode, "no-cors");
});

it("does not probe public WebSocket addresses", async () => {
  calls.length = 0;
  await requestObsNetworkAccess(new URL("wss://obs.example.com:4455"));
  await requestObsNetworkAccess(new URL("ws://obs.example.com:4455"));
  assert.equal(calls.length, 0);
});

it("continues to WebSocket as soon as the local permission is granted", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const previous = globalThis.fetch;
  const permission = new FakePermission();
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { permissions: { query: async () => permission } },
  });
  globalThis.fetch = (_, options) =>
    new Promise((_, reject) => {
      options?.signal?.addEventListener("abort", () => reject(Error("cancelled")));
      permission.state = "granted";
      permission.dispatchEvent(new Event("change"));
    });
  try {
    assert.equal(await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455")), undefined);
  } finally {
    globalThis.fetch = previous;
    if (descriptor) Object.defineProperty(globalThis, "navigator", descriptor);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});

it("skips the probe when the browser does not support local network requests", async () => {
  calls.length = 0;
  Reflect.deleteProperty(globalThis.Request.prototype, "targetAddressSpace");
  try {
    await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455"));
    assert.equal(calls.length, 0);
  } finally {
    Object.defineProperty(globalThis.Request.prototype, "targetAddressSpace", {
      configurable: true,
      value: "",
    });
  }
});

it("distinguishes an unreachable server from denied access", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const permission = new FakePermission();

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { permissions: { query: async () => permission } },
  });

  try {
    permission.state = "prompt";
    assert.equal(await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455")), "unreachable");

    calls.length = 0;
    permission.state = "denied";
    assert.equal(await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455")), "access-denied");

    permission.state = "granted";
    assert.equal(await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455")), undefined);
    assert.equal(calls.length, 0);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "navigator", descriptor);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});
