import type { SceneLight } from "../render-cache.js";

type Row = Map<number, SceneLight[]>;
type Lookup = (x: number, y: number) => readonly SceneLight[];
const empty: readonly SceneLight[] = [];

function addToRow(row: Row, first: number, last: number, light: SceneLight) {
  for (let i = first; i <= last; i++) {
    const list = row.get(i);
    if (list) list.push(light);
    else row.set(i, [light]);
  }
}

export function lightIndex(lights: readonly SceneLight[]): Lookup {
  if (lights.length < 32) return () => lights;

  // Each light touches at most nine cells. Keep the original order to break ties.
  let size = 64;
  for (const light of lights) size = Math.max(size, light.rad);

  const rows = new Map<number, Row>();
  const cell = (position: number) => Math.floor(position / size);

  for (const light of lights) {
    const { x, y, rad } = light;

    if (![x - rad, x + rad, y - rad, y + rad].every((n) => Number.isSafeInteger(cell(n))))
      return () => lights;

    for (let j = cell(y - rad); j <= cell(y + rad); j++) {
      let row = rows.get(j);
      if (!row) {
        row = new Map();
        rows.set(j, row);
      }

      addToRow(row, cell(x - rad), cell(x + rad), light);
    }
  }

  return (x, y) => rows.get(cell(y))?.get(cell(x)) ?? empty;
}
