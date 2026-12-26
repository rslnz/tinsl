import { batchesFor, type OutputBatch } from "../../../shared/scene/output.js";
import { isItemHidden, sourceKey } from "../../../shared/scene/scene.js";
import type { Channel } from "./channels.js";
import type { Output } from "./use-output.js";

export interface BatchChange {
  batch: OutputBatch;
  channel?: Channel;
  before?: OutputBatch;
  move: boolean;
  enabled: boolean;
}

function origin(batch: OutputBatch, previous: Map<string, OutputBatch>) {
  const first = batch.items[0];
  if (!first) return;

  const ids = new Set(batch.items.map((item) => item.id));

  return [...previous.values()].find((old) =>
    old.items.some(
      (item) => ids.has(item.id) && sourceKey(item.target) === sourceKey(first.target),
    ),
  );
}

function removedChannels(
  before: Map<string, OutputBatch>,
  batches: Map<string, OutputBatch>,
  existing: Map<string, Channel>,
) {
  // A channel missing from both snapshots may be an unreadable or newer source.
  // Only a confirmed batch can be removed, including when the scene is cleared.
  const removed = new Map<string, Channel>();
  for (const key of before.keys()) {
    const channel = existing.get(key);
    if (channel?.binding.inputName && !batches.has(key)) removed.set(key, channel);
  }

  return removed;
}

function isMuted(previous: Output | undefined, from?: OutputBatch) {
  return !!from && (previous?.hidden || previous?.muted?.includes(from.key));
}

export function planPublication(
  prefix: string,
  channels: Channel[],
  output?: Output,
  previous?: Output,
) {
  const before = previous ? batchesFor(previous.project) : new Map<string, OutputBatch>();
  const batches = output ? batchesFor(output.project) : new Map<string, OutputBatch>();
  const existing = new Map(channels.map((c) => [c.key.slice(prefix.length), c]));
  const unchanged = new Set<string>();
  const changes: BatchChange[] = [];

  const removed = removedChannels(before, batches, existing);

  for (const batch of batches.values()) {
    const prior = before.get(batch.key);
    if (prior && JSON.stringify(batch) === JSON.stringify(prior)) {
      unchanged.add(batch.key);
      continue;
    }

    let channel = existing.get(batch.key);
    const from = prior ?? origin(batch, before);
    const move = !channel && !!from && removed.has(from.key);
    if (move && from) {
      channel = removed.get(from.key);
      removed.delete(from.key);
    }

    if (!channel && batch.items.every((item) => isItemHidden(item, batch))) continue;

    const muted = isMuted(previous, from);
    changes.push({ batch, channel, before: from, move, enabled: !muted });
  }

  return { changes, removed: [...removed.values()], batches, unchanged };
}
