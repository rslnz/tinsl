export interface PoolGrid {
  left: number;
  count: number;
  slots: Pick<DOMRect, "left" | "width" | "top" | "bottom">[];
}

export function poolDestination(grid: PoolGrid, from: number, x: number, y: number): number {
  if (x < grid.left) return from;
  let boundary = -1;
  for (const [index, slot] of grid.slots.entries()) {
    if (y < slot.top || y > slot.bottom) continue;
    boundary = index + Number(x > slot.left + slot.width / 2);
    if (boundary === index) break;
  }

  // The add button can be the only cell on the last row.
  const end = Math.min(boundary, grid.count);
  return end < 0 ? from : end - Number(from < end);
}
