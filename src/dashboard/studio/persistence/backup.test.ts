import assert from "node:assert/strict";
import { it } from "node:test";
import { DECORATION_VERSION, versioned } from "../../../shared/decoration-format.js";
import {
  blank,
  place,
  placementBox,
  type Source,
  screen,
  styleFor,
} from "../../../shared/scene/scene.js";
import { initialLayout } from "../../../shared/widget/layout.js";
import { appendProject, parseArchive } from "../../obs/archive-record.js";
import { destinations, encodeBackup, parseBackup } from "./backup.js";
import { inventory, matchSource, mergeScenes, planWidgets, subset } from "./project-transfer.js";

import { createWidget, serializeWidget } from "./widget-storage.js";

const target: Source = { id: "old", name: "Cam", input: "Cam", z: 0, box: [0, 0, 180, 120] };
const item = place("lights", 0, target, "lights");
const backup = {
  version: 1 as const,
  scenes: [{ key: "old", name: "Talk" }],
  project: { items: [item], styles: { lights: styleFor("lights") } },
  images: {},
};
const scene = { key: "new", name: "Talk", sources: [{ ...target, id: "new" }] };

it("rejects incompatible backups and dangling scene references", () => {
  assert.throws(() => parseBackup({ ...backup, version: 2 }));
  assert.throws(() => parseBackup({ ...backup, scenes: [] }));
});

it("relinks a unique source by name across collections", () => {
  const keys = destinations(backup, [scene]);
  assert.equal(matchSource(target, scene, { key: keys[0] ?? "", sources: new Map() })?.id, "new");
});

it("requires a choice for ambiguous targets", () => {
  const other = { ...scene, sources: [...scene.sources, { ...target, id: "another" }] };
  assert.equal(matchSource(target, other, { key: "new", sources: new Map() }), undefined);
});

it("accepts backups containing widgets and rejects malformed widget entries", () => {
  const widgetItem = place("lights", blank, screen, "w1");
  const widget = {
    name: "Widget 1",
    created: 1000,
    document: {
      scene: blank,
      id: "w1",
      layout: { ...initialLayout({ width: 1920, height: 1080 }), contain: true, crop: false },
      project: { items: [widgetItem], styles: { w1: styleFor("lights") } },
    },
  };

  const parsed = parseBackup({
    version: 1,
    scenes: [],
    project: { items: [], styles: {} },
    widgets: [widget],
    images: {},
  });
  const doc = parsed.widgets?.[0]?.document;
  assert.ok(doc?.layout);
  assert.equal(doc.project.schemaVersion, DECORATION_VERSION);
  assert.equal(doc.layout.crop, false);
  assert.ok(!("contain" in doc.layout));

  assert.throws(() =>
    parseBackup({
      version: 1,
      scenes: [],
      project: { items: [], styles: {} },
      widgets: [{ name: "" }],
      images: {},
    }),
  );
});

const choice = { key: scene.key, sources: new Map<string, string>() };
const second = { ...item, id: "second", scene: 1, style: "other" };
const pair = {
  items: [item, second],
  styles: { ...backup.project.styles, other: styleFor("tinsel") },
};

it("exports only the selected scene, renumbered with just its own styles", () => {
  const result = subset(
    { project: pair, scenes: [scene, { ...scene, key: "two" }] },
    new Set([1]),
    new Set(),
  );
  assert.deepEqual(
    result.scenes.map((s) => s.key),
    ["two"],
  );
  assert.deepEqual(result.project.items, [{ ...second, scene: 0 }]);
  assert.deepEqual(Object.keys(result.project.styles), ["other"]);
});

it("makes missing scenes available for manual reassignment", () => {
  const data = inventory({
    project: { ...pair, items: [{ ...item, scene: -1, missingScene: "lost" }] },
    scenes: [],
  });
  assert.equal(data.scenes[0]?.key, "lost");
  assert.equal(data.project.items[0]?.scene, 0);
  assert.equal(data.project.items[0]?.missingScene, undefined);
});

it("separates the visibility of two missing scenes before remapping a backup", () => {
  const unavailable = [
    { ...item, scene: -1, missingScene: "lost", missingVisibility: { scene: true, source: false } },
    {
      ...item,
      scene: -1,
      id: "second",
      missingScene: "other",
      missingVisibility: { scene: false, source: true },
    },
  ];

  const data = inventory({ scenes: [], project: { ...backup.project, items: unavailable } });
  const parsed = parseBackup({ ...backup, ...data, project: versioned(data.project) });

  assert.deepEqual(parsed.project.hiddenScenes, [0]);
  assert.deepEqual(parsed.project.hiddenSources, ["1:old"]);
  assert.ok(parsed.project.items.every((entry) => !entry.missingVisibility && !entry.missingScene));
});

it("adds independent copies while preserving the imported style links", () => {
  const linked = { ...item, id: "linked", contour: item.id };
  const project = mergeScenes(
    backup.project,
    [scene],
    { ...backup.project, items: [item, linked] },
    [choice],
  );
  const [before, copy, other] = project.items;
  assert.equal(before, item);
  assert.notEqual(copy?.id, item.id);
  assert.notEqual(copy?.style, item.style);
  assert.equal(copy?.style, other?.style);
  assert.equal(other?.contour, copy?.id);
  assert.equal(copy?.target.id, "new");
});

it("keeps existing items and scales points for a manually assigned input", () => {
  const camera = {
    ...target,
    id: "cam",
    input: "New name",
    box: [10, 5, 90, 60] as typeof target.box,
  };
  const incoming = {
    ...backup.project,
    items: [
      {
        ...item,
        points: [
          [0, 0],
          [180, 120],
        ] as [number, number][],
      },
    ],
  };
  const project = mergeScenes(pair, [{ ...scene, sources: [camera] }], incoming, [
    { ...choice, sources: new Map([["old", "cam"]]) },
  ]);
  assert.deepEqual(project.items.slice(0, 2), pair.items);
  assert.equal(project.items.length, 3);
  assert.deepEqual(project.items[2]?.points, [
    [10, 5],
    [100, 65],
  ]);
});

it("rejects unmatched sources instead of silently importing hidden decorations", () => {
  assert.throws(() => mergeScenes(pair, [{ ...scene, sources: [] }], backup.project, [choice]));
});

it("adds widgets with unique names without replacing the originals", () => {
  const a = createWidget("Widget", { width: 100, height: 100 });
  const b = createWidget("Other", { width: 200, height: 200 });
  const saved = serializeWidget(a);
  assert.ok(saved);
  const changes = new Map<string, unknown>();
  const { entries, selected } = planWidgets([a, b], [saved, saved], changes);
  assert.deepEqual(
    entries.map((w) => w.name),
    ["Widget", "Other", "Widget (2)", "Widget (3)"],
  );
  assert.equal(entries[0], a);
  assert.equal(entries[1], b);
  assert.equal(changes.has(b.file.key), false);
  assert.equal(changes.has(a.file.key), false);
  assert.equal(changes.get("selected-widget"), entries[selected]?.file.key);
});

it("rejects duplicate decoration identifiers", () => {
  assert.throws(() =>
    parseBackup({ ...backup, project: { ...backup.project, items: [item, item] } }),
  );
});

it("keeps a UUID match reserved when another imported scene has the same name", () => {
  const data = {
    ...backup,
    scenes: [
      { key: "gone", name: "Talk" },
      { key: "new", name: "Old" },
    ],
  };
  assert.deepEqual(destinations(data, [scene]), ["", "new"]);
});

it("rejects a particle widget without its required colors before saving it", () => {
  const style = styleFor("snow");
  const widget = createWidget(
    "Rain",
    { width: 640, height: 360 },
    { items: [place("snow", blank, screen, "a")], styles: { a: style } },
  );
  const saved = serializeWidget(widget);
  assert.ok(saved);
  Reflect.deleteProperty(style.weather, "colors");
  assert.throws(() => parseBackup({ ...backup, widgets: [saved] }), /Invalid widgets/);
});

it("checks the decoration format independently of the backup version", () => {
  assert.equal(parseBackup(backup).project.items.length, 1);
  assert.throws(
    () =>
      parseBackup({
        ...backup,
        project: { ...backup.project, schemaVersion: DECORATION_VERSION + 1 },
      }),
    /Unsupported decoration format/,
  );
  assert.throws(
    () =>
      parseBackup({
        ...backup,
        widgets: [{ document: { project: { schemaVersion: DECORATION_VERSION + 1 } } }],
      }),
    /Unsupported decoration format/,
  );
});

it("reserves names of protected widgets when importing", () => {
  const widget = serializeWidget(createWidget("Camera", { width: 1280, height: 720 }));
  assert.ok(widget);
  const { entries } = planWidgets([], [widget], new Map(), [{ name: "Camera" }]);
  assert.equal(entries[0]?.name, "Camera (2)");
});

it("validates and remaps hiddenScenes, hiddenSources, and auto-matched layerAnchor", () => {
  assert.throws(() =>
    parseBackup({ ...backup, project: { ...backup.project, hiddenScenes: [5] } }),
  );
  assert.throws(() =>
    parseBackup({ ...backup, project: { ...backup.project, hiddenSources: ["5:old"] } }),
  );

  const sub = subset(
    {
      scenes: [scene, { ...scene, key: "two" }],
      project: { ...pair, hiddenScenes: [1], hiddenSources: ["1:old"] },
    },
    new Set([1]),
    new Set(),
  );

  assert.deepEqual(sub.project.hiddenScenes, [0]);
  assert.deepEqual(sub.project.hiddenSources, ["0:old"]);

  const anchored = {
    ...place("snow", 0, screen, "s"),
    layerAnchor: "old",
    level: 1,
  };

  const merged = mergeScenes(
    { items: [], styles: {} },
    [scene],
    {
      items: [item, anchored],
      styles: { ...backup.project.styles, s: styleFor("snow") },
      hiddenScenes: [0],
      hiddenSources: ["0:old"],
    },
    [choice],
  );

  assert.equal(merged.items[1]?.layerAnchor, "new");
  assert.deepEqual(merged.hiddenScenes, [0]);
  assert.deepEqual(merged.hiddenSources, ["0:new"]);
});

it("bakes v1 inset limits into the scene before editing and preserves per-side overrides", () => {
  const snow = {
    ...place("snow", 0, target, "snow"),
    offset: -14,
    insets: { Left: -2, Top: 9 },
    contain: true,
  };
  const original = { schemaVersion: 1, items: [snow], styles: { snow: styleFor("snow") } };

  const parsed = parseBackup({ ...backup, project: original });
  const first = parsed.project.items[0];
  assert.ok(first);
  assert.equal(parsed.project.schemaVersion, DECORATION_VERSION);
  assert.ok(!("contain" in first));
  assert.deepEqual(placementBox(first), [0, 9, 180, 111]);
  assert.deepEqual(placementBox({ ...first, offset: -10 }), [0, 9, 190, 121]);
  assert.equal(original.schemaVersion, 1);
  assert.equal(snow.insets.Left, -2);
  assert.deepEqual(parseBackup(encodeBackup(parsed, {})).project, parsed.project);
});

it("preserves backup, scene and project extensions while rebuilding image and visibility indexes", () => {
  const data = {
    ...backup,
    custom: { format: 5 },
    scenes: [
      { key: "unused", name: "Empty" },
      { ...scene, disabled: ["Camera"], future: "scene" },
    ],
    project: {
      ...backup.project,
      items: [{ ...item, scene: 1 }],
      custom: { zoom: 2 },
      hiddenScenes: [0],
      hiddenSources: ["1:old"],
    },
    images: { old: "outdated" },
  };

  const contents = inventory(parseBackup(data));
  assert.ok(!("images" in contents));

  const result = encodeBackup(contents, { fresh: "new" });
  assert.deepEqual(result, {
    ...data,
    scenes: [{ name: scene.name, key: scene.key, future: "scene" }],
    project: { ...versioned(backup.project), custom: { zoom: 2 }, hiddenSources: ["0:old"] },
    images: { fresh: "new" },
  });
});

it("only reuses source extensions with the original OBS scene and input", () => {
  const old = { ...item, target: { ...target, device: "unknown" } };
  const data = { ...backup.project, items: [old] };
  const source = (origin: string, id: string) => {
    const active = { ...scene, sources: [{ ...target, id }] };
    const result = mergeScenes({ items: [], styles: {} }, [active], data, [{ ...choice, origin }]);
    return result.items[0]?.target;
  };

  const unchanged = source(scene.key, target.id);
  assert.ok(unchanged && "device" in unchanged && unchanged.device === "unknown");
  const moved = source("another", target.id);
  assert.ok(moved && !("device" in moved));
  const replaced = source(scene.key, "new");
  assert.ok(replaced && replaced.id === "new" && !("device" in replaced));
});

it("exports only project data and scene identifiers from a live OBS catalog", () => {
  const archive = parseArchive(
    JSON.stringify({
      id: "input",
      revision: 2,
      version: 1,
      scene: scene.key,
      box: target.box,
      extra: "private input",
      project: { ...backup.project, extra: "private batch" },
    }),
  )?.archive;
  assert.ok(archive);

  const project = { items: [], styles: {} };
  appendProject(project, archive.project);
  const live = { ...scene, disabled: ["Mic"], extra: "private catalog" };

  const result = encodeBackup({ project, scenes: [live] }, {});

  assert.deepEqual(result, {
    ...backup,
    project: versioned({ items: archive.project.items, styles: archive.project.styles }),
    scenes: [{ name: scene.name, key: scene.key }],
  });
});

it("preserves pixel offsets through backup and import at a different OBS resolution", () => {
  const fixed = {
    ...item,
    pixelCanvas: { width: 1280, height: 720 },
    points: [
      [12, 6],
      [120, 90],
    ] as [number, number][],
  };
  const project = versioned({ ...backup.project, items: [fixed] });
  const parsed = parseBackup(JSON.parse(JSON.stringify({ ...backup, project })));
  const video = { width: 2560, height: 1440 };
  const restored = mergeScenes({ items: [], styles: {} }, [scene], parsed.project, [choice], video);
  assert.deepEqual(restored.items[0]?.pixelCanvas, video);
  assert.deepEqual(restored.items[0]?.points, [
    [6, 3],
    [60, 45],
  ]);
});

it("rejects unsafe pixel references before migrating or opening a backup", () => {
  const pixelCanvas = { width: 1e308, height: 720 };
  const items = [{ ...item, pixelCanvas }];
  for (const schemaVersion of [1, 2]) {
    const project = { ...backup.project, schemaVersion, items };
    assert.throws(() => parseBackup({ ...backup, project }), /Invalid project backup/);
  }
});

it("rejects overflowing coordinates after remapping a valid backup", () => {
  const points = [
    [1, 10],
    [1e308, 100],
  ];
  const pixelCanvas = { width: 1920, height: 1080 };
  const items = [{ ...item, points, pixelCanvas }];
  const parsed = parseBackup({ ...backup, project: versioned({ ...backup.project, items }) });
  const video = { width: 640, height: 720 };
  assert.throws(
    () => mergeScenes({ items: [], styles: {} }, [scene], parsed.project, [choice], video),
    /Invalid scene geometry/,
  );
});
