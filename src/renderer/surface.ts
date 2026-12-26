export function createCanvas(
  width: number,
  height: number,
  opts?: CanvasRenderingContext2DSettings,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = opts ? canvas.getContext("2d", opts) : canvas.getContext("2d");
  return ctx ? { canvas, ctx } : undefined;
}
