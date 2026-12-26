import { batchesFor, batchKey, type OutputBatch } from "../../../shared/scene/output.js";
import { isItemHidden, type Scene } from "../../../shared/scene/scene.js";
import { type Binding, createBinding, loadBindings, saveBinding } from "../../obs/bindings.js";
import { prefixFor } from "../../obs/scene-archive.js";
import type { Catalog } from "./scenes.js";
import type { Output } from "./use-output.js";

export interface Channel {
  key: string;
  binding: Binding;
}

export function channelList(address: string, scope: string, scene: Scene): Channel[] {
  const prefix = prefixFor(scope, scene);

  return Object.entries(loadBindings(address, prefix)).map(([key, binding]) => ({ key, binding }));
}

export async function createChannel(address: string, key: string): Promise<Channel> {
  const binding = await createBinding();
  await saveBinding(address, key, binding);

  return { key, binding };
}

function channelFor(channels: Channel[], prefix: string, batch: OutputBatch): Channel | undefined {
  return channels.find((channel) => channel.key === prefix + batch.key);
}

export function confirmedChannel(catalog: Catalog, scene: Scene, { key, binding }: Channel) {
  if (!binding.inputName || !binding.revision || binding.pending) return false;
  if (!catalog.canArchive) return true;

  const record = catalog.archives.get(binding.inputName);
  const item = record?.archive.project.items[0];
  return (
    !!item &&
    record.archive.scene === scene.key &&
    record.binding.id === binding.id &&
    record.binding.revision === binding.revision &&
    key === prefixFor(catalog.scope, scene) + batchKey(item)
  );
}

export function restoredOutput(
  address: string,
  catalog: Catalog,
  scene: Scene,
  output: Output,
): Output | undefined {
  const prefix = prefixFor(catalog.scope, scene);
  const channels = channelList(address, catalog.scope, scene);
  const present = catalog.outputItems.get(scene.name);
  const batches = batchesFor(output.project);
  if (!batches.size && !present?.size) return;

  const muted: string[] = [];
  let published = 0;

  for (const batch of batches.values()) {
    const channel = channelFor(channels, prefix, batch);
    const name = channel?.binding.inputName;
    if (!name && batch.items.every((item) => isItemHidden(item, batch))) continue;
    if (!channel || !name || !present?.has(name) || !confirmedChannel(catalog, scene, channel))
      return;

    published++;
    if (!present.get(name)) muted.push(batch.key);
  }

  return {
    ...output,
    hidden: published ? muted.length === published : output.hidden,
    muted: muted.length && muted.length !== published ? muted : undefined,
  };
}

export function requireExisting(
  channels: Channel[],
  prefix: string,
  batches: Map<string, OutputBatch>,
) {
  const present = channels.filter((channel) => channel.binding.inputName);
  const presentKeys = new Set(present.map((channel) => channel.key.slice(prefix.length)));
  const expected = [...batches.values()].filter(
    (batch) =>
      presentKeys.has(batch.key) || !batch.items.every((item) => isItemHidden(item, batch)),
  );

  if (
    expected.length !== present.length ||
    present.some((channel) => !batches.has(channel.key.slice(prefix.length)))
  )
    throw Error("Apply this scene to update its sources.");
}
