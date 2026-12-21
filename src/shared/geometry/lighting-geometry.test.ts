import assert from "node:assert/strict";
import { test } from "node:test";
import type { Point2D } from "../widget/schema.js";
import { beamBounds, beamLevels, projectBeam } from "./lighting-geometry.js";

const line: Point2D[] = [
  [0, 0],
  [500, 0],
];
function bounds(points: Point2D[]) {
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(
    (v) => Math.round(v * 1e6) / 1e6,
  );
}

function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
}

test("the projected emitter width includes 20 pixels at every tilt", () => {
  for (const tilt of [0, 30, 60, 89, 90, -90]) {
    const points = projectBeam(line, true, { distance: 400, spread: 0, tilt })(1).flat();
    const radians = (tilt * Math.PI) / 180;
    const across = points.map(([x, y]) => x * Math.cos(radians) + y * Math.sin(radians));
    close(Math.max(...across) - Math.min(...across), 500 * Math.cos(radians) + 20);
  }
});

test("the beam retains axial reach through the full turn for every spread", () => {
  for (const left of [true, false]) {
    for (const tilt of [-90, -89, -60, 0, 60, 89, 90]) {
      for (const spread of [-100, -50, 0, 11, 56, 100]) {
        const angle = ((left ? 1 : -1) * (tilt - 90) * Math.PI) / 180;
        const dx = Math.cos(angle),
          dy = Math.sin(angle);
        const beam = projectBeam(line, left, { distance: 320, spread, tilt });
        for (const t of [0.25, 1]) {
          const projection = beam(t)
            .flat()
            .map(([x, y]) => x * dx + y * dy);
          close(Math.max(...projection) - Math.max(0, 500 * dx), 320 * t);
        }
      }
    }
  }
});

test("convergence changes the transverse width without retracting the leading edge", () => {
  for (const tilt of [0, 60, 90]) {
    const angle = ((tilt - 90) * Math.PI) / 180;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    for (const spread of [-100, -50, 0]) {
      const points = projectBeam(line, true, { distance: 800, spread, tilt })(1).flat();
      const width = points
        .filter(([x, y]) => Math.abs(x * dx + y * dy - 500 * dx - 800) < 1e-6)
        .map(([x, y]) => x * -dy + y * dx);
      close(Math.max(...width) - Math.min(...width), (tilt === 0 ? 520 : 20) * (1 + spread / 100));
    }
  }
});

test("a normal beam narrows across the full source and ends at one tip", () => {
  const beam = projectBeam(line, true, { distance: 400, spread: -100, tilt: 0 });
  const points = beam(1).flat();
  assert.deepEqual(bounds(points), [-10, -400, 510, 0]);
  assert.equal(points.length, 3);
  assert.ok(points.some(([x, y]) => Math.abs(x - 250) < 1e-6 && y === -400));
});

test("tilted brightness contours converge evenly to one tip", () => {
  const path: Point2D[] = [
    [0, 0],
    [1536, 0],
  ];
  for (const tilt of [-41, 41]) {
    const beam = projectBeam(path, true, { distance: 1000, spread: -100, tilt });
    const far = beam(1)
      .flat()
      .filter(([, y]) => y < -10);
    assert.equal(far.length, 1);
    const tip = far[0];
    assert.ok(tip);
    for (const t of [0.25, 0.5, 0.75]) {
      const edge = beam(t)
        .flat()
        .filter(([, y]) => y < -10);
      assert.ok(edge.length >= 2);
      // The only variation in depth across a straight source is its thickness.
      for (const [, y] of edge) assert.ok(Math.abs(y - tip[1] * t) <= 10 * (1 - t));
    }
  }
});

test("tangent light widens on both sides of the source", () => {
  const beam = projectBeam(line, true, { distance: 500, spread: 100, tilt: 90 });
  assert.deepEqual(bounds(beam(1).flat()), [0, -510, 1000, 510]);
});

test("a bend shares a single joint and only the free end extends", () => {
  const path: Point2D[] = [
    [0, 0],
    [100, 0],
    [100, 200],
  ];
  const pieces = projectBeam(path, true, { distance: 150, spread: 0, tilt: 90 })(1);
  assert.deepEqual(bounds(pieces.flat()), [0, -10, 110, 350]);
  const arc = pieces.flat().filter(([x, y]) => x > 100.01 && y < -0.01);
  assert.ok(arc.length > 3);
  for (const [x, y] of arc) close(Math.hypot(x - 100, y), 10);
});

test("a short step does not restrict the reach of the following edge", () => {
  const beam = projectBeam(
    [
      [0, 0],
      [800, 0],
      [800, 120],
      [1650, 120],
    ],
    true,
    { distance: 1000, tilt: 0, spread: 0 },
  );
  for (const t of [0.2, 0.5, 1]) {
    const depth = 120 - 1000 * t;
    const face = beam(t).find((poly) => poly.some(([x, y]) => x > 1650 && y === 120));
    assert.ok(face);
    const xs = face.filter(([, y]) => Math.abs(y - depth) < 1e-6).map(([x]) => x);
    assert.ok(Math.min(...xs) < 1000 && Math.max(...xs) > 1600);
  }
});

test("the two sides of an inward bend converge at a shared tip", () => {
  const path: Point2D[] = [
    [0, 0],
    [768, 292],
    [1536, 0],
  ];
  const pieces = projectBeam(path, true, { distance: 1000, tilt: 0, spread: -100 })(1);
  const tip = 292 - (1000 * Math.hypot(768, 292)) / 768;
  assert.equal(
    pieces.filter((poly) => poly.some(([x, y]) => Math.hypot(x - 768, y - tip) < 1e-6)).length,
    2,
  );
});

test("duplicate and collinear points leave a beam unchanged", () => {
  const light = { distance: 1000, spread: 11, tilt: -90 };
  assert.deepEqual(
    projectBeam(
      [
        [0, 0],
        [0, 0],
        [90, 0],
        [500, 0],
      ],
      true,
      light,
    )(0.5),
    projectBeam(line, true, light)(0.5),
  );
  assert.deepEqual(
    projectBeam(
      [
        [0, 0],
        [0, 0],
      ],
      true,
      light,
    )(1),
    [],
  );
});

test("export includes intermediate sections on a sharp bend", () => {
  const beam = projectBeam(
    [
      [0, 0],
      [40, 0],
      [40, 180],
      [90, 120],
    ],
    true,
    { distance: 1000, tilt: 41, spread: -50 },
  );
  const samples = beamLevels.flatMap((t) => beam(t).flat());
  const full = bounds([...samples, ...beam(1).flat()]);
  assert.notDeepEqual(full, bounds(beam(1).flat()));
  assert.deepEqual(bounds(beamBounds(beam)), full);
});
