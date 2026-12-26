// WebCodecs uses microseconds. Keep positive delays, including sub-20 ms frames.
// GIF permits zero-delay updates; an absent timing block has a different default.
export function frameDuration(micros?: number | null): number {
  if (micros === 0) return 20_000;
  return micros && Number.isFinite(micros) && micros > 0 ? micros : 100_000;
}

// Keep both endpoints, spreading the remaining bitmap budget across the loop.
export function sampleIndices(count: number, limit: number): number[] {
  const length = Math.min(count, limit);
  return Array.from({ length }, (_, i) =>
    length < 2 ? 0 : Math.floor((i * (count - 1)) / (length - 1)),
  );
}

export function frameIndex(frames: readonly { endSec: number }[], seconds: number): number {
  const total = frames.at(-1)?.endSec;
  if (!total) return 0;
  const remainder = seconds % total;
  const time = remainder < 0 ? remainder + total : remainder;
  const index = frames.findIndex((frame) => time < frame.endSec);
  return index < 0 ? frames.length - 1 : index;
}
