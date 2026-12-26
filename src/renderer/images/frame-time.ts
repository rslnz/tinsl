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

export interface TimedFrame<T> {
  bitmap: T;
  endSec: number;
}

export function frameTimeline<T>(count: number, limit: number) {
  const indices = sampleIndices(count, limit);
  const frames: TimedFrame<T>[] = [];
  let micros = 0;

  return {
    frames,
    retain: (index: number) => indices[frames.length] === index,
    append(bitmap: T | null, duration?: number | null) {
      micros += frameDuration(duration);
      const endSec = micros / 1e6;
      const last = frames.at(-1);
      if (bitmap !== null) frames.push({ bitmap, endSec });
      else if (last) last.endSec = endSec;
    },
    result: () => ({ frames, totalSec: micros / 1e6 }),
  };
}

export function frameIndex(frames: readonly { endSec: number }[], seconds: number): number {
  const total = frames.at(-1)?.endSec;
  if (!total) return 0;
  const remainder = seconds % total;
  const time = remainder < 0 ? remainder + total : remainder;
  const index = frames.findIndex((frame) => time < frame.endSec);
  return index < 0 ? frames.length - 1 : index;
}
