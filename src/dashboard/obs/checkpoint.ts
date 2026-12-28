import { type Archive, type ParsedArchive, parseArchive } from "./archive-record.js";
import type { ObsClient } from "./client.js";
import { requests, supportsPersistentData } from "./features.js";

function slot(id: string) {
  return { realm: "OBS_WEBSOCKET_DATA_REALM_GLOBAL", slotName: `tinsl.archive.${id}` };
}

export async function canCheckpoint(client: ObsClient): Promise<boolean> {
  return supportsPersistentData(await requests(client));
}

// Private settings are flushed with the scene collection, sometimes only on normal exit.
// The checkpoint must stay small: OBS rewrites the entire persistent file for each slot.
export async function checkpoint(client: ObsClient, id: string, record?: Archive): Promise<void> {
  if (!(await canCheckpoint(client))) return;

  const key = slot(id);
  const expected = record ? JSON.stringify(record) : "";

  await client.request("SetPersistentData", { ...key, slotValue: expected });

  const { slotValue } = await client.request("GetPersistentData", key);
  if (slotValue !== expected) throw Error("OBS did not confirm the saved configuration.");
}

export async function readCheckpoint(
  client: ObsClient,
  id: string,
): Promise<ParsedArchive | undefined> {
  if (!(await canCheckpoint(client))) return;

  const { slotValue } = await client.request("GetPersistentData", slot(id));
  const record = parseArchive(slotValue);
  return record?.archive.id === id ? record : undefined;
}
