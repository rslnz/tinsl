import assert from "node:assert/strict";
import { after, it } from "node:test";
import {
  isLocalObsAddress,
  needsSecureDomainHint,
  requestObsNetworkAccess,
} from "./obs-network.js";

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

it("shows the permission hint for local WebSocket addresses", () => {
  for (const address of [
    "ws://127.0.0.1:4455",
    "wss://localhost:4455",
    "ws://192.168.1.20:4455",
    "ws://stream-pc.local:4455",
    "ws://[::1]:4455",
  ]) {
    assert.equal(isLocalObsAddress(address), true, address);
  }

  for (const address of ["", "https://localhost", "wss://obs.example.com"]) {
    assert.equal(isLocalObsAddress(address), false, address);
  }
});

it("explains insecure custom domains without warning on local or secure addresses", () => {
  assert.equal(needsSecureDomainHint("ws://obs.home:4455"), true);
  assert.equal(needsSecureDomainHint("ws://obs.local:4455"), false);
  assert.equal(needsSecureDomainHint("wss://obs.home:4455"), false);
});

it("waits for a permission decision before timing out the HTTP probe", async () => {
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const oldFetch = globalThis.fetch;
  const oldSetTimeout = globalThis.setTimeout;
  const oldClearTimeout = globalThis.clearTimeout;
  const permission = new FakePermission();
  let finish: (() => void) | undefined;
  let timeoutStarted = false;
  let timeoutCleared = false;

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { permissions: { query: async () => permission } },
  });
  globalThis.fetch = () =>
    new Promise<Response>((resolve) => {
      finish = () => resolve(new Response());
    });
  globalThis.setTimeout = (() => {
    timeoutStarted = true;
    return 1;
  }) as unknown as typeof globalThis.setTimeout;

  globalThis.clearTimeout = () => {
    timeoutCleared = true;
  };

  try {
    const pending = requestObsNetworkAccess(new URL("ws://127.0.0.1:4455"));
    await Promise.resolve();
    assert.equal(timeoutStarted, false);
    permission.state = "granted";
    permission.dispatchEvent(new Event("change"));
    assert.equal(timeoutStarted, true);
    finish?.();
    await pending;
    assert.equal(timeoutCleared, true);
  } finally {
    if (navigatorDescriptor) Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
    else Reflect.deleteProperty(globalThis, "navigator");
    globalThis.fetch = oldFetch;
    globalThis.setTimeout = oldSetTimeout;
    globalThis.clearTimeout = oldClearTimeout;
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

it("explains failures before and after permission was denied", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const permission = new FakePermission();

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { permissions: { query: async () => permission } },
  });

  try {
    permission.state = "prompt";
    assert.match(
      (await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455"))) ?? "",
      /content blockers/,
    );

    permission.state = "denied";
    assert.match(
      (await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455"))) ?? "",
      /browser site settings/,
    );

    permission.state = "granted";
    assert.equal(await requestObsNetworkAccess(new URL("ws://127.0.0.1:4455")), undefined);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "navigator", descriptor);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});
