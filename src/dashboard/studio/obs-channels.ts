import type { Scene } from "../../shared/scene.js";
import { batchesFor, type OutputBatch } from "../../shared/scene-output.js";
import { type Binding, createBinding, loadBindings, saveBinding } from "../obs/obs-bindings.js";
import { prefixFor } from "../obs/scene-archive.js";
import type { Catalog } from "./obs-scenes.js";
import type { Output } from "./use-output.js";

export interface Channel {
  key: string;
  binding: Binding;
  legacy: boolean;
}

export function channelList(address: string, scope: string, scene: Scene): Channel[] {
  const prefix = prefixFor(scope, scene);

  return Object.entries(loadBindings(address)).flatMap(([key, binding]) => {
    if (!key.startsWith(prefix)) return [];

    return [{ key, binding, legacy: /^-?\d+$/.test(key.slice(prefix.length)) }];
  });
}

export async function createChannel(address: string, key: string): Promise<Channel> {
  const binding = await createBinding();
  saveBinding(address, key, binding);

  return { key, binding, legacy: false };
}

export function channelFor(
  channels: Channel[],
  prefix: string,
  batch: OutputBatch,
): Channel | undefined {
  return (
    channels.find((channel) => channel.key === prefix + batch.key) ??
    channels.find((channel) => channel.legacy && channel.key === prefix + batch.level)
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
    const name = channelFor(channels, prefix, batch)?.binding.inputName;
    if (!name || !present.has(name)) return;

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
