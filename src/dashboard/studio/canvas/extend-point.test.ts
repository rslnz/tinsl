import assert from "node:assert/strict";
import { it } from "node:test";
import { pointLine } from "../../../shared/geometry/point-shape.js";
import {
  changePlacement,
  type Project,
  place,
  screen,
  styleFor,
} from "../../../shared/scene/scene.js";
import { isSceneProject } from "../../../shared/scene/validation.js";
import { layer } from "../../../shared/scene/widget.js";
import { editPath } from "./path-history.js";

const pointShape = { x: 25, y: 50 };
const kinds = ["lights", "neon", "cap", "icicles", "tinsel", "lighting"] as const;
function fixture(): Project {
  return {
    items: kinds.map((k) => ({ ...place(k, 0, screen, k), contour: "group", pointShape })),
    styles: Object.fromEntries(kinds.map((k) => [k, styleFor(k)])),
  };
}

it("extends a moved point from its current position for the entire group", () => {
  const project = fixture();
  const first = project.items[0];
  assert.ok(first);
  const point = { ...pointShape, x: 40 };
  project.items = changePlacement(project.items, first, { pointShape: point });
  assert.ok(project.items.every((p) => p.pointShape?.x === 40));
  assert.ok(isSceneProject(project));
  const doc = { scene: 0, id: first.id, project };
  const next = editPath(doc, project.items[0], pointLine(screen.box, point, [900, 400]), false);
  assert.ok(isSceneProject(next.project));
  assert.deepEqual(next.project.styles, project.styles);
  for (const p of next.project.items) {
    assert.equal(p.pointShape, undefined);
    assert.deepEqual(p.points, [
      [512, 360],
      [900, 400],
    ]);
  }

  assert.ok(project.items.every((p) => p.pointShape === point));
});

it("chooses a second point inside the target near its right edge", () => {
  const box: [number, number, number, number] = [100, 60, 400, 200];
  assert.deepEqual(pointLine(box, { ...pointShape, x: 95 }), [
    [480, 160],
    [380, 160],
  ]);
  assert.deepEqual(pointLine(box, pointShape, [200, 160]), []);
});

it("limits each point decoration without overwriting the style used after extension", () => {
  const { items, styles } = fixture();
  for (const p of items) {
    const style = styles[p.style];
    assert.ok(style);
    const original = structuredClone(style);
    const config = layer(p, style);
    assert.ok("effects" in config);
    assert.deepEqual(config.points, [[0.25, 0.5]]);
    assert.deepEqual(style, original);
  }
});

it("keeps an empty point available and excludes area-only decorations", () => {
  const { items, styles } = fixture();
  const empty = { ...items[0], style: "" };
  assert.ok(isSceneProject({ items: [empty], styles: {} }));
  for (const kind of ["snow", "textures"] as const) {
    assert.ok(
      !isSceneProject({
        items: [{ ...empty, style: kind }],
        styles: { ...styles, [kind]: styleFor(kind) },
      }),
    );
  }
});

it("validates point geometry and rejects a simultaneous contour", () => {
  const { items, styles } = fixture();
  const item = items[0];
  assert.ok(item);
  const valid = { items: [item], styles };
  assert.ok(isSceneProject(valid));
  assert.equal(
    isSceneProject({
      items: [
        {
          ...item,
          points: [
            [0, 0],
            [1, 1],
          ],
        },
      ],
      styles,
    }),
    false,
  );
  assert.equal(
    isSceneProject({ items: [{ ...item, pointShape: { ...pointShape, x: 101 } }], styles }),
    false,
  );
});

it("applies point strand defaults only while rendering the point", () => {
  const project = fixture();
  const item = project.items[0],
    style = project.styles.lights;
  assert.ok(item && style);
  style.effect.mounting = "hanging";
  style.effect.fringeMix = "strand";
  const track = layer(item, style);
  assert.ok("effects" in track);
  assert.equal(track.effects[0]?.fringeMix, "bulb");
  assert.equal(track.effects[0]?.blinkAngle, 90);
  const next = editPath(
    { scene: 0, id: item.id, project },
    item,
    pointLine(screen.box, pointShape),
    false,
  );
  assert.equal(next.project.styles.lights?.effect.fringeMix, "strand");
  assert.equal(next.project.styles.lights?.effect.blinkAngle, undefined);
});
