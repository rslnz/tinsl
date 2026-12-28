import assert from "node:assert/strict";
import { it } from "node:test";
import { batchesFor, publicationFrame } from "../../../shared/scene/output.js";
import { place, type Scene, type Source, screen, styleFor } from "../../../shared/scene/scene.js";
import { isDecorTrack } from "../../../shared/widget/schema.js";
import { type Archive, applyOverlayPosition } from "../../obs/archive-record.js";
import { followOutput, reattach, reconcileDocument, restoredFrame } from "./reconcile.js";

const camera: Source = { id: "1", input: "Cam", name: "Cam", z: 0, box: [0, 0, 300, 300] };
const game: Scene = { key: "game", name: "Game", sources: [camera] };
const chat: Scene = { key: "chat", name: "Chat", sources: [] };
const lights = place("lights", 0, camera, "lights");
const project = { items: [lights], styles: { lights: styleFor("lights") } };
const doc = { project, id: lights.id, scene: 0 };

it("retains the selected decoration through a scene rename and reorder", () => {
  const scenes = [chat, { ...game, name: "New" }];
  const next = reconcileDocument(doc, [game, chat], { scenes, scope: "", program: 0 });

  assert.equal(next.scene, 1);
  assert.equal(next.id, lights.id);
  assert.equal(next.project.items[0]?.scene, 1);
});

it("keeps missing scene drafts separate until the same UUID returns", () => {
  const replacement = { ...game, key: "other" };
  const list = { scenes: [replacement], scope: "", program: 0 };
  const next = reconcileDocument(doc, [game], list);
  assert.equal(next.project.items[0]?.scene, -1);
  assert.equal(next.id, "");

  const restored = reconcileDocument(next, ["other"], { ...list, scenes: [replacement, game] });
  assert.deepEqual(restored.project.items, [
    { ...lights, scene: 1, target: { ...camera, shape: undefined } },
  ]);
});

it("restores source visibility without unhiding manually hidden decorations", () => {
  const hidden = { ...game, disabled: [camera.id], sources: [] };
  const paused = reattach(lights, hidden);
  const manual = reattach({ ...lights, hidden: true }, hidden);

  assert.ok(paused.hidden);
  assert.ok(!reattach(paused, game).hidden);
  assert.ok(reattach(manual, game).hidden);
});

it("moves published geometry and preserves its style and frame", () => {
  const moved: Source = { ...camera, z: 2, box: [100, 100, 400, 400] };
  const output = { hidden: false, project };
  const next = followOutput(output, { ...game, sources: [moved] }, game);

  assert.equal(next.project.styles, project.styles);
  assert.deepEqual(next.project.items[0]?.target.box, moved.box);
  assert.equal(next.project.items[0]?.level, 3);
  assert.equal(followOutput(next, { ...game, sources: [moved] }), next);
});

it("keeps full-scene snow above a newly added source", () => {
  const snow = place("snow", 0, screen, "snow", "snow", game.sources);
  const top = { ...camera, id: "2", z: 2 };
  assert.equal(reattach(snow, { ...game, sources: [top, camera] }, { old: game }).level, 3);
});

it("scales explicit contour points when a bound OBS source moves or resizes", () => {
  const contoured = {
    ...lights,
    closed: true,
    points: [
      [0, 0],
      [300, 0],
      [300, 300],
      [0, 300],
    ] as [number, number][],
  };
  const moved: Source = { ...camera, box: [100, 50, 600, 150] };
  const next = reattach(contoured, { ...game, sources: [moved] }, { old: game });

  assert.deepEqual(next.points, [
    [100, 50],
    [700, 50],
    [700, 200],
    [100, 200],
  ]);
});

it("scales handles independently on each axis and drops the old rotation base", () => {
  const points: [number, number][] = [
    [10, 10],
    [30, 20],
  ];
  const contoured = {
    ...lights,
    points,
    curves: { 0: { outgoing: [4, 6] as [number, number] } },
    rotationBase: { points, angle: 0 },
  };
  const resized: Source = { ...camera, box: [100, 50, 600, 150] };
  const next = reattach(contoured, { ...game, sources: [resized] }, { old: game });
  assert.deepEqual(next.points?.[0], [120, 55]);
  assert.deepEqual(next.curves?.[0]?.outgoing, [8, 3]);
  assert.equal(next.rotationBase, undefined);
});

it("preserves and remaps hiddenScenes and hiddenSources when scenes reorder", () => {
  const other: Scene = { key: "intro", name: "Intro", sources: [] };
  const doc = {
    scene: 0,
    id: lights.id,
    project: {
      ...project,
      hiddenScenes: [0],
      hiddenSources: [`0:${camera.id}`],
    },
  };

  const next = reconcileDocument(doc, [game, other], {
    scenes: [other, game],
    program: 0,
    scope: "obs",
  });

  assert.deepEqual(next.project.hiddenScenes, [1]);
  assert.deepEqual(next.project.hiddenSources, [`1:${camera.id}`]);
});

it("recovers scene and source hiding after a scene disappears, reloads and returns", () => {
  const hidden = { ...project, hiddenSources: ["0:1"], hiddenScenes: [0] };
  const without = { scenes: [chat], scope: "", program: 0 };

  const removed = reconcileDocument({ ...doc, project: hidden }, [game, chat], without);
  const saved = reconcileDocument(removed, [chat], without);
  const restored = reconcileDocument(JSON.parse(JSON.stringify(saved)), [chat.key], {
    ...without,
    scenes: [chat, game],
  });

  assert.deepEqual(restored.project.hiddenScenes, [1]);
  assert.deepEqual(restored.project.hiddenSources, ["1:1"]);
  assert.equal(restored.project.items[0]?.hidden, undefined);
  assert.equal(restored.project.items[0]?.missingScene, undefined);
});

it("keeps target extensions for a reconnected source and refreshes OBS metadata", () => {
  const original = { ...camera, uid: camera.id, kind: "former", custom: "test" };
  const source: Source = { id: camera.id, name: "New", z: 1, box: camera.box };
  const next = reattach({ ...lights, target: original }, { ...game, sources: [source] });
  assert.deepEqual(next.target, { ...source, custom: "test", shape: undefined });
});

it("keeps pixel offsets from the source when both the OBS frame and source change", () => {
  const item = {
    ...lights,
    pixelCanvas: { width: 1280, height: 720 },
    points: [
      [10, 20],
      [30, 40],
    ] as [number, number][],
    curves: { 0: { outgoing: [8, 6] as [number, number] } },
  };
  const source: Source = { ...camera, box: [70, 90, 450, 200] };
  const scene = { ...game, sources: [source] };
  const video = { width: 2560, height: 1440 };
  const next = reattach(item, scene, { old: game, video });
  assert.deepEqual(next.points, [
    [75, 100],
    [85, 110],
  ]);
  assert.deepEqual(next.curves?.[0]?.outgoing, [4, 3]);
  assert.deepEqual(next.pixelCanvas, video);
  assert.deepEqual(reattach(next, scene, { old: scene, video }), next);
});

it("keeps the full inset area of a legacy pixel-sized atmosphere on source resize", () => {
  const video = { width: 1280, height: 720 };
  const snow = { ...place("snow", 0, camera, "a"), offset: 10, pixelCanvas: video };
  const moved: Source = { ...camera, box: [20, 40, 600, 300] };
  const next = reattach(snow, { ...game, sources: [moved] }, { old: game, video, kind: "snow" });
  assert.equal(next.closed, true);
  assert.deepEqual(next.points, [
    [30, 50],
    [310, 50],
    [310, 330],
    [30, 330],
  ]);
});

it("applies an OBS overlay move once across a resolution change for mixed units", () => {
  const pixelCanvas = { width: 1280, height: 720, extra: "metadata" };
  const line = {
    ...lights,
    target: screen,
    points: [
      [320, 72],
      [480, 144],
    ] as [number, number][],
  };
  const point = {
    ...lights,
    id: "point",
    target: screen,
    contour: "point",
    pointShape: { x: 25, y: 10 },
    pixelCanvas,
  };
  const archive: Archive = {
    version: 1,
    id: "overlay",
    revision: 1,
    scene: game.key,
    box: [0, 0, 1280, 720],
    project: { ...project, items: [point, { ...line, id: "fixed", pixelCanvas }, line] },
  };
  const video = { width: 2560, height: 1440 };
  const moved = applyOverlayPosition(archive, [100, 18], video);
  const output = followOutput({ project: moved.project, hidden: false }, game, undefined, video);
  const [anchor, fixed, relative] = output.project.items;

  assert.deepEqual(anchor?.pointShape, { x: 16.40625, y: 6.25 });
  assert.deepEqual(fixed?.points?.[0], [210, 45]);
  assert.deepEqual(fixed?.pixelCanvas, { ...pixelCanvas, ...video });
  assert.deepEqual(relative?.points?.[0], [370, 81]);
});

it("preserves the screen position of a fixed point inside a custom area", () => {
  const target: Source = { id: "area", name: "Area", z: 0, box: [100, 120, 120, 140] };
  const point = {
    ...lights,
    target,
    contour: "point",
    pointShape: { x: 25, y: 50 },
    pixelCanvas: { width: 1280, height: 720 },
  };
  const resized = reattach(point, game, { old: game, video: { width: 2560, height: 720 } });
  assert.equal(resized.target, target);
  assert.ok(resized.pointShape);
  assert.equal((100 + (120 * resized.pointShape.x) / 100) * 2, 130);
  assert.equal(resized.pointShape.y, 50);
});

it("restores both units to the actual Browser Source before opening the OBS workspace", () => {
  const pixelCanvas = { width: 1280, height: 720 };
  const point = { ...lights, target: screen, contour: "a", pointShape: { x: 75, y: 20 } };
  const relative = { ...point, id: "relative", contour: "b", pointShape: { x: 25, y: 10 } };
  const archive: Archive = {
    version: 1,
    id: "overlay",
    revision: 1,
    scene: game.key,
    box: [0, 0, 1280, 720],
    project: { ...project, items: [{ ...point, pixelCanvas }, relative] },
  };

  const video = { width: 2560, height: 1440 };
  for (const input of [pixelCanvas, video]) {
    const snapshot = restoredFrame(archive, game, video, input);
    assert.ok(snapshot);
    const [fixed, fluid] = snapshot.layers;
    assert.ok(fixed && isDecorTrack(fixed) && fixed.points?.[0]);
    assert.ok(fluid && isDecorTrack(fluid) && fluid.points?.[0]);
    assert.equal(fixed.points[0][0] * input.width, 960);
    assert.equal(fluid.points[0][0] * input.width, 640);
    assert.deepEqual(fixed.pixelFrame, input);
    assert.equal(fluid.pixelFrame, undefined);
  }

  assert.equal(archive.project.items[0]?.pointShape?.x, 75);
});

it("keeps an OBS move exactly once through replay, publication and another reconnect", () => {
  const video = { width: 1280, height: 720 };
  const point = { ...lights, target: screen, contour: "a", pointShape: { x: 25, y: 10 } };
  const archive: Archive = {
    version: 1,
    id: "overlay",
    revision: 1,
    scene: game.key,
    box: [0, 0, 1280, 720],
    project: { ...project, items: [{ ...point, pixelCanvas: video }] },
  };

  const moved = applyOverlayPosition(archive, [100, 18], video);
  const replay = restoredFrame(moved, game, video, {});
  const batch = batchesFor(moved.project).values().next().value;
  assert.ok(batch);
  const { box, config } = publicationFrame(batch, video, true, moved.box);
  assert.deepEqual(box, [100, 18, 1280, 720]);
  assert.deepEqual(replay, config);
  const layer = config.layers[0];
  assert.ok(layer && isDecorTrack(layer) && layer.points?.[0]);
  assert.equal(layer.points[0][0] * box[2] + box[0], 420);
  const saved = { ...moved, box };
  assert.equal(applyOverlayPosition(saved, [100, 18], video), saved);
});
