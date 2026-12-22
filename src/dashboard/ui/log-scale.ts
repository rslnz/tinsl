// The track represents speed, while the value editor shows seconds per cycle.
export function speedPosition(seconds: number, min: number, max: number): number {
  return (100 * Math.log(max / Math.min(max, Math.max(min, seconds)))) / Math.log(max / min);
}

export function durationAt(position: number, min: number, max: number): number {
  if (position <= 0) return max;
  if (position >= 100) return min;
  return Number((max * (min / max) ** (position / 100)).toFixed(2));
}

export function parseDuration(text: string) {
  const match = /^(?:(\d+)m\s*)?(?:(\d+)s?)?$/i.exec(text.trim());
  if (!match || (!match[1] && !match[2])) return Number.NaN;
  return Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0);
}

// Each second below one minute and each whole minute get one track step.
export function timePosition(seconds: number) {
  return seconds < 60 ? seconds : 59 + Math.round(seconds / 60);
}

export function timeAt(position: number) {
  return position < 60 ? position : (position - 59) * 60;
}
