import assert from "node:assert/strict";
import { it } from "node:test";
import { DECORATION_VERSION } from "../../shared/decoration-format.js";
import { place, type Source, screen, styleFor } from "../../shared/scene/scene.js";
import {
  type Archive,
  applyOverlayPosition,
  archiveDelta,
  archiveImages,
  hasNewerBinding,
  parseArchive,
  preserveArchiveFields,
  recoverPosition,
} from "./archive-record.js";

it("ignores a stale archive after an interrupted layer move within the same scene", () => {
  const original = { id: "source", key: "test", revision: 1 };
  const bindings = { "scene:background": { ...original, revision: 2, pending: true } };
  assert.ok(hasNewerBinding(bindings, "scene:", original));
  assert.ok(!hasNewerBinding(bindings, "other:", original));
  assert.ok(!hasNewerBinding(bindings, "scene:", { ...original, revision: 2 }));
});

const style = styleFor("lights");
style.effect.assets = ["a", "b"];

const record: Archive = {
  version: 1,
  id: "source",
  scene: "game",
  revision: 2,
  project: { items: [place("lights", 0, screen, "lights")], styles: { lights: style } },
  box: [0, 0, 1920, 1080],
};

const image = "data:image/png;base64,AA==";

it("updates the archive without resending existing files and clears removed ones", () => {
  const patch = archiveDelta(record, new Set(["a", "c"]), { b: image });

  assert.deepEqual(patch, { tinsl: JSON.stringify(record), tinsl_b: image, tinsl_c: "" });
  assert.deepEqual(archiveImages({ tinsl_a: image, ...patch }, record.project), {
    a: image,
    b: image,
  });
});

it("replaces tinslState with a migrated archive without removing referenced images", () => {
  const item = { ...place("lights", 0, screen, "lights"), contain: true, offset: -12 };
  const project = { ...record.project, items: [item], schemaVersion: 1 };
  const archive = parseArchive(JSON.stringify({ ...record, project }))?.archive;
  assert.ok(archive);
  const fields = archiveDelta(archive, new Set(["a", "b"]), {}, true);
  assert.equal(fields.tinslState, "");
  assert.equal(fields.tinsl_a, undefined);
  const saved = parseArchive(fields.tinsl)?.archive;
  assert.deepEqual(saved, archive);
  assert.deepEqual(saved?.project.items, [{ ...record.project.items[0], offset: 0 }]);
});

it("rejects invalid or unrecognized checkpoints", () => {
  assert.equal(parseArchive("{"), undefined);
  assert.equal(parseArchive(JSON.stringify({ ...record, version: 9 })), undefined);
});

it("preserves the OBS position after a rollback while recovering a newer style", () => {
  const target: Source = {
    id: "camera",
    input: "Camera",
    name: "Camera",
    z: 0,
    box: [20, 5, 200, 100],
  };
  const shifted: Source = { ...target, box: [60, 5, 200, 100] };
  const saved = {
    ...record,
    project: { ...record.project, items: [place("lights", 0, target, "lights")] },
  };
  const item = { ...place("lights", 0, shifted, "lights"), offset: 17 };
  const latest = { ...record, revision: 3, project: { ...record.project, items: [item] } };
  const scene = { key: "game", name: "Game", sources: [target] };
  const video = { width: 1920, height: 1080 };
  const result = recoverPosition(latest, saved, scene, video);

  assert.equal(result.revision, 3);
  assert.equal(result.project.items[0]?.offset, 17);
  assert.deepEqual(result.project.items[0]?.target.box, target.box);
  assert.equal(recoverPosition(latest, saved, { ...scene, sources: [shifted] }, video), latest);
});

it("shifts decoration coordinates when a tinsl overlay is moved in OBS", () => {
  const customBox: Source = {
    id: "area",
    uid: "local",
    input: "",
    name: "Frame 1",
    z: 0,
    box: [100, 100, 400, 300],
  };
  const base: Archive = {
    ...record,
    box: [80, 90, 440, 340],
    project: { ...record.project, items: [place("lights", 0, customBox, "lights")] },
  };
  const video = { width: 1920, height: 1080 };

  assert.equal(applyOverlayPosition(base, [80.4, 90.2], video), base);

  const moved = applyOverlayPosition(base, [230, 165], video);

  assert.deepEqual(moved.box, [230, 165, 440, 340]);
  assert.deepEqual(moved.project.items[0]?.target.box, [200, 150, 400, 300]);
  assert.deepEqual(moved.project.items[0]?.points?.[0], [200, 150]);
});

it("moves an attached point without losing its extensions or converting it to a path", () => {
  const pointShape = { x: 20, y: 30, extra: "metadata" };
  const target = { ...screen, id: "area", uid: "camera", input: "Cam" };
  const item = { ...place("lights", 0, target, "a"), contour: "a", pointShape };
  const archive: Archive = {
    ...record,
    box: [0, 0, 100, 100],
    project: { items: [item], styles: { a: style } },
  };
  const moved = applyOverlayPosition(archive, [128, 72], { width: 1280, height: 720 }).project
    .items[0];
  assert.deepEqual(moved?.pointShape, { ...pointShape, x: 30, y: 40 });
  assert.equal(moved?.target, target);
  assert.equal(moved?.points, undefined);
});

it("restores a moved atmosphere as the full inset area, not just its top edge", () => {
  const item = { ...place("snow", 0, screen, "snow"), offset: 10 };
  const archive = { ...record, project: { items: [item], styles: { snow: styleFor("snow") } } };
  const moved = applyOverlayPosition(archive, [100, 0], { width: 1280, height: 720 });
  const saved = parseArchive(JSON.stringify(moved))?.archive.project.items[0];
  assert.ok(saved?.closed);
  assert.deepEqual(saved.points, [
    [110, 10],
    [1370, 10],
    [1370, 710],
    [110, 710],
  ]);
});

it("does not fall back to stale OBS data on an unsupported decoration version", () => {
  assert.ok(parseArchive(JSON.stringify(record)));
  assert.throws(
    () =>
      parseArchive(
        JSON.stringify({
          ...record,
          project: { ...record.project, schemaVersion: DECORATION_VERSION + 1 },
        }),
      ),
    /Unsupported decoration format/,
  );
});

it("opens v1 archives and reads v2 group visibility independently of the archive revision", () => {
  const legacy = parseArchive(
    JSON.stringify({ ...record, project: { ...record.project, schemaVersion: 1 } }),
  );
  assert.ok(legacy?.migrated);
  assert.equal(legacy.archive.project.schemaVersion, DECORATION_VERSION);

  const project = {
    ...legacy.archive.project,
    schemaVersion: 2,
    hiddenScenes: [0],
    hiddenSources: ["0:screen"],
  };

  const next = parseArchive(JSON.stringify({ ...legacy.archive, project }));

  assert.equal(next?.migrated, false);
  assert.deepEqual(next?.archive.project, project);
  assert.equal(next?.archive.revision, record.revision);
  assert.equal(next?.archive.version, 1);
});

it("keeps extensions only for the same archive binding and never restores old visibility", () => {
  const old = parseArchive(
    JSON.stringify({
      ...record,
      custom: { a: 1 },
      project: { ...record.project, future: 3, hiddenScenes: [0], hiddenSources: ["0:screen"] },
    }),
  )?.archive;
  assert.ok(old);

  const next = {
    ...record,
    project: { ...record.project, schemaVersion: DECORATION_VERSION },
    revision: 9,
  };
  const saved = preserveArchiveFields(next, old);

  assert.deepEqual(saved, { ...next, custom: { a: 1 }, project: { ...next.project, future: 3 } });
  assert.deepEqual(preserveArchiveFields(next, { ...old, id: "other" }), next);
  assert.deepEqual(preserveArchiveFields(next, { ...old, scene: "other" }), next);
});
