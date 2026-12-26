import type { Point2D } from "../shared/widget/schema.js";
import type { Textures } from "../shared/widget/textures.js";

interface Edge {
  x: number;
  y: number;
  dx: number;
  dy: number;
  lenSq: number;
}

function edgesOf(points: Point2D[]): Edge[] {
  return points.flatMap(([x, y], index) => {
    const [endX, endY] = points[(index + 1) % points.length] ?? [x, y];
    const dx = endX - x;
    const dy = endY - y;
    const lenSq = dx * dx + dy * dy;
    return lenSq > 1e-6 ? [{ x, y, dx, dy, lenSq }] : [];
  });
}

function nearestOnEdge(x: number, y: number, edge: Edge): Point2D {
  const t = Math.max(
    0,
    Math.min(1, ((x - edge.x) * edge.dx + (y - edge.y) * edge.dy) / edge.lenSq),
  );
  return [edge.x + t * edge.dx, edge.y + t * edge.dy];
}

function edgeField(x: number, y: number, edges: Edge[]): number {
  let nearest = Infinity;
  for (const edge of edges) {
    const px = x - edge.x;
    const py = y - edge.y;
    const t = Math.max(0, Math.min(1, (px * edge.dx + py * edge.dy) / edge.lenSq));
    nearest = Math.min(nearest, (px - t * edge.dx) ** 2 + (py - t * edge.dy) ** 2);
  }

  return Math.sqrt(nearest);
}

function cornersOf(width: number, height: number, edges: Edge[]): Point2D[] {
  const corners: Point2D[] = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  return corners.map(([x, y]) => {
    let nearest: Point2D = [x, y];
    let distance = Infinity;
    for (const edge of edges) {
      const point = nearestOnEdge(x, y, edge);
      const candidate = (x - point[0]) ** 2 + (y - point[1]) ** 2;
      if (candidate < distance) {
        nearest = point;
        distance = candidate;
      }
    }

    return nearest;
  });
}

function coverageAt(
  value: Textures,
  x: number,
  y: number,
  width: number,
  height: number,
  edges: Edge[],
  corners: Point2D[],
): number {
  if (value.coverage === "whole") return 1;

  const shortSide = Math.min(width, height);
  const reach = Math.max(1, shortSide * (0.04 + value.depth * 0.005));
  let distance = 0;
  switch (value.coverage) {
    case "edges":
      distance = edgeField(x, y, edges);
      break;
    case "top":
      distance = y;
      break;
    case "right":
      distance = width - x;
      break;
    case "bottom":
      distance = height - y;
      break;
    case "left":
      distance = x;
      break;
    case "corners": {
      let minSq = Infinity;
      for (const [cx, cy] of corners) {
        const dSq = (x - cx) ** 2 + (y - cy) ** 2;
        if (dSq < minSq) minSq = dSq;
      }

      distance = Math.sqrt(minSq) * 0.75;
      break;
    }
  }

  return Math.max(0, 1 - distance / reach) ** 1.4;
}

export type Coverage = (x: number, y: number) => number;

export function usesPolygon(value: Textures): boolean {
  return value.coverage === "edges" || value.coverage === "corners";
}

export function textureCoverage(
  points: Point2D[],
  value: Textures,
  width: number,
  height: number,
): Coverage {
  const edges = usesPolygon(value) ? edgesOf(points) : [];
  const corners = value.coverage === "corners" ? cornersOf(width, height, edges) : [];
  return (x, y) => coverageAt(value, x, y, width, height, edges, corners);
}
