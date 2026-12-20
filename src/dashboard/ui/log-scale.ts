// The track represents speed, while the value editor shows seconds per cycle.
export function speedPosition(seconds: number, min: number, max: number): number {
  return (100 * Math.log(max / Math.min(max, Math.max(min, seconds)))) / Math.log(max / min);
}

export function durationAt(position: number, min: number, max: number): number {
  if (position <= 0) return max;
  if (position >= 100) return min;
  return Number((max * (min / max) ** (position / 100)).toFixed(2));
}
