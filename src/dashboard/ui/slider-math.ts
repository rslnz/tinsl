export function clamp(value: number, min: number, max: number): number {
  const hi = Math.max(min, max);
  return Math.max(min, Math.min(hi, value));
}

export function sliderKeyTarget(
  key: string,
  value: number,
  min: number,
  max: number,
  step: number,
  shift = false,
): number | undefined {
  const delta = step * (shift ? 10 : 1);
  if (key === "ArrowRight" || key === "ArrowUp") return value + delta;
  if (key === "ArrowLeft" || key === "ArrowDown") return value - delta;
  if (key === "Home") return min;
  if (key === "End") return max;
  return undefined;
}
