import assert from "node:assert/strict";
import { it } from "node:test";
import { sameSources, sceneKey, sourcesIn } from "./obs-scenes.js";

const video = { width: 1920, height: 1080 };

function row(sourceName: string, sceneItemId: number) {
  return {
    sourceName,
    sceneItemId,
    sceneItemTransform: { width: 320, height: 240, alignment: 5 },
  };
}

const camera = row("Camera", 1);
const chat = row("Chat", 2);
const owned = new Set(["Overlay"]);
const sources = sourcesIn([camera, chat], video, owned);

it("ignores hidden sources and managed overlays when assigning levels", () => {
  const rows = [camera, row("Overlay", 3), { ...row("Game", 4), sceneItemEnabled: false }, chat];
  const current = sourcesIn(rows, video, owned);

  assert.deepEqual(
    current.map(({ name, z }) => [name, z]),
    [
      ["Chat", 2],
      ["Camera", 0],
    ],
  );
  assert.ok(sameSources(current, sources));
});

it("detects reordered sources with identical bounds", () => {
  assert.ok(!sameSources(sourcesIn([chat, camera], video, owned), sources));
});

it("detects an additional visible source", () => {
  assert.ok(!sameSources(sourcesIn([camera, chat, row("Game", 4)], video, owned), sources));
});

it("identifies a scene by UUID even if its name is reused", () => {
  assert.equal(sceneKey([{ sceneName: "Game", sceneUuid: "new" }], "Game"), "new");
  assert.equal(sceneKey([], "Game"), undefined);
});
