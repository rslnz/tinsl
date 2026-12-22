import { noise } from "../math.js";

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

// Wrap the noise lattice so the edges of a drifting tile always meet.
function field(x: number, y: number, n: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = smooth(x - i),
    v = smooth(y - j);
  const sample = (a: number, b: number) => noise((a % n) + (b % n) * n, n * 379);
  const top = sample(i, j) * (1 - u) + sample(i + 1, j) * u;
  const bottom = sample(i, j + 1) * (1 - u) + sample(i + 1, j + 1) * u;
  return top * (1 - v) + bottom * v;
}

// Only the tint changes while dragging the color picker.
const fields = new Map<boolean, Uint8ClampedArray>();

export function opacityField(dense: boolean) {
  const size = 256;
  const existing = fields.get(dense);
  if (existing) return existing;
  const fieldAlpha = new Uint8ClampedArray(size * size);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / size,
      y = Math.floor(i / size) / size;
    const a = x + 0.14 * field(5 * x, 5 * y, 5),
      bent = y + 0.12 * field(6 * x, 6 * y, 6);
    let value = 0;
    for (let n = 4; n <= 64; n *= 2) value += ((field(a * n, bent * n, n) - 0.5) * 4) / n;
    const alpha = dense
      ? Math.max(0, Math.min(1, 0.35 + value * 1.35))
      : Math.max(0, 0.13 + value * 0.33);
    fieldAlpha[i] = 255 * alpha;
  }

  fields.set(dense, fieldAlpha);
  return fieldAlpha;
}

// Bilinear sampling lets the cloud edges travel by fractions of a texel.
export function sample(data: Uint8ClampedArray, x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = x - i,
    v = y - j;
  const a = i & 255,
    b = (i + 1) & 255,
    top = (j & 255) * 256,
    bottom = ((j + 1) & 255) * 256;
  const first = (data[top + a] ?? 0) * (1 - u) + (data[top + b] ?? 0) * u;
  const second = (data[bottom + a] ?? 0) * (1 - u) + (data[bottom + b] ?? 0) * u;
  return first * (1 - v) + second * v;
}
