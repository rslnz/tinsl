import assert from "node:assert/strict";
import { it } from "node:test";
import { place, type Scene, type Source, screen, styleFor } from "../../../shared/scene/scene.js";
import { followOutput, reattach, reconcileDocument } from "./reconcile.js";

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
  assert.equal(reattach(snow, { ...game, sources: [top, camera] }, game).level, 3);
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
  const next = reattach(contoured, { ...game, sources: [moved] }, game);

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
  const next = reattach(contoured, { ...game, sources: [resized] }, game);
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
