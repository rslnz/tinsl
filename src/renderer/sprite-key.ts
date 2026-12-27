export function spriteKey(shape: string, size: number, color: string, glow: number): string {
  // Imported shapes and colors can both contain "|", so mark where the shape ends.
  return [shape.length, shape, Math.round(size * 2) / 2, color, Math.round(glow)].join("|");
}
