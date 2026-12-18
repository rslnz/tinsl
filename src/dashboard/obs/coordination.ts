import { isRecord } from "../../shared/index.js";
import type { ObsClient } from "./client.js";
import { requests } from "./features.js";
import type { ObsSession } from "./use-obs-connection.js";

const realm = "OBS_WEBSOCKET_DATA_REALM_GLOBAL";

export async function readVersion(client: ObsClient, group: string): Promise<string> {
  const available = await requests(client);
  if (!available.has("GetPersistentData") || !available.has("SetPersistentData")) return "";

  const { slotValue } = await client.request("GetPersistentData", {
    realm,
    slotName: `tinsl.version.${group}`,
  });

  return typeof slotValue === "string" ? slotValue : "";
}

export async function broadcast(client: ObsClient, action: "claim" | "release" | "published") {
  if (!(await requests(client)).has("BroadcastCustomEvent")) return;

  await client.request("BroadcastCustomEvent", {
    eventData: { tinsl: { version: 1, sender: client.id, action } },
  });
}

export async function commitVersion(client: ObsClient, group: string): Promise<string> {
  const available = await requests(client);
  let version = "";

  if (available.has("GetPersistentData") && available.has("SetPersistentData")) {
    version = crypto.randomUUID();
    await client.request("SetPersistentData", {
      realm,
      slotName: `tinsl.version.${group}`,
      slotValue: version,
    });
  }

  await broadcast(client, "published").catch(() => {});
  return version;
}

export function coordinate(
  { client, address }: ObsSession,
  refresh: () => void,
  change: (active: boolean) => void,
) {
  const channel =
    typeof BroadcastChannel === "function" ? new BroadcastChannel(`tinsl:${address}`) : null;
  let owner: string = client.id;

  function send(action: "claim" | "release") {
    channel?.postMessage({ version: 1, sender: client.id, action });
    void broadcast(client, action).catch(() => {});
  }

  function claim() {
    const inactive = owner !== client.id;
    owner = client.id;
    change(true);
    send("claim");
    if (inactive) refresh();
  }

  // An OBS dock can regain input without receiving another window focus event.
  function claimOnInput() {
    if (owner !== client.id) claim();
  }

  function receive(data: unknown) {
    if (
      !isRecord(data) ||
      data.version !== 1 ||
      typeof data.sender !== "string" ||
      data.sender === client.id
    )
      return;

    if (data.action === "published") refresh();
    if (data.action === "release" && data.sender === owner) claim();

    if (data.action === "claim") {
      owner = data.sender;
      change(false);
    }
  }

  const release = () => {
    if (owner === client.id) send("release");
  };

  client.onCustom = receive;
  if (channel) channel.onmessage = (event) => receive(event.data);

  window.addEventListener("focus", claim);
  window.addEventListener("pointerdown", claimOnInput, true);
  window.addEventListener("keydown", claimOnInput, true);
  window.addEventListener("pagehide", release);
  claim();

  return () => {
    window.removeEventListener("focus", claim);
    window.removeEventListener("pointerdown", claimOnInput, true);
    window.removeEventListener("keydown", claimOnInput, true);
    window.removeEventListener("pagehide", release);
    client.onCustom = undefined;
    release();
    channel?.close();
  };
}
