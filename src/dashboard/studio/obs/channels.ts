import { batchesFor, batchKey, type OutputBatch } from "../../../shared/scene/output.js";
import type { Scene } from "../../../shared/scene/scene.js";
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

  return Object.entries(loadBindings(address)).flatMap(([key, binding]) =>
    key.startsWith(prefix) ? [{ key, binding }] : [],
  );
}

export async function createChannel(address: string, key: string): Promise<Channel> {
  const binding = await createBinding();
  saveBinding(address, key, binding);

  return { key, binding };
}

export function channelFor(
  channels: Channel[],
  prefix: string,
  batch: OutputBatch,
): Channel | undefined {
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
  if (!present?.size) return;

  const batches = batchesFor(output.project);
  const muted: string[] = [];

  for (const batch of batches.values()) {
    const channel = channelFor(channels, prefix, batch);
    const name = channel?.binding.inputName;
    if (!channel || !name || !present.has(name) || !confirmedChannel(catalog, scene, channel))
      return;

    if (!present.get(name)) muted.push(batch.key);
  }

  return {
    ...output,
    hidden: batches.size ? muted.length === batches.size : output.hidden,
    muted: muted.length && muted.length !== batches.size ? muted : undefined,
  };
}

export function requireExisting(
  channels: Channel[],
  prefix: string,
  batches: Map<string, OutputBatch>,
) {
  const present = channels.filter((channel) => channel.binding.inputName);

  if (
    batches.size !== present.length ||
    present.some((channel) => !batches.has(channel.key.slice(prefix.length)))
  )
    throw Error("Apply this scene to update its sources.");
}
