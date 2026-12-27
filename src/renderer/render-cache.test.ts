import assert from "node:assert/strict";
import { it } from "node:test";
import { createRenderCache, RasterCache, rasterCoordinate } from "./render-cache.js";

const tile = { width: 1, height: 1 };
const noRaster = () => undefined;

function frame(cache: RasterCache<typeof tile>, keys: string[], raster = tile): string[] {
  cache.beginFrame();
  const misses: string[] = [];

  for (const key of keys) {
    const value = cache.getOrCreate(key, () => {
      misses.push(key);
      return raster;
    });
    assert.equal(value, raster);
  }

  return misses;
}

it("ignores translation noise but distinguishes edits that change feather alpha", () => {
  const width = 19.996;
  assert.equal(rasterCoordinate(width), rasterCoordinate(800 + width - 800));
  assert.notEqual(rasterCoordinate(width), rasterCoordinate(19.9962));
});

it("shares the pixel budget across small rasters and evicts the least recently used first", () => {
  const cache = new RasterCache<typeof tile>(2, 100);
  const small = { width: 10, height: 5 };
  for (const key of ["a", "b", "c", "d"]) {
    cache.getOrCreate(key, () => small);
  }

  assert.equal(cache.size, 4);
  cache.beginFrame();
  cache.getOrCreate("a", noRaster);
  cache.getOrCreate("e", () => ({ width: 10, height: 10 }));
  assert.equal(cache.size, 3);
  assert.equal(cache.getOrCreate("d", noRaster), small);
  assert.equal(cache.getOrCreate("a", noRaster), small);
});

it("keeps full-size rasters when rounding pushes their dimensions over the budget", () => {
  const sprite = { canvas: { width: 11, height: 10 } };
  const cache = new RasterCache<typeof sprite>(2, 100);
  for (const key of ["a", "b", "c"]) {
    cache.beginFrame();
    cache.getOrCreate(key, () => sprite);
  }

  assert.equal(cache.size, 2);
  assert.equal(cache.getOrCreate("a", noRaster), undefined);
  assert.equal(cache.getOrCreate("b", noRaster), sprite);
});

it("bounds the number of tiny rasters even when their pixels fit", () => {
  const cache = new RasterCache<typeof tile>(2, 100);
  for (let i = 0; i < 100; i++) {
    cache.beginFrame();
    cache.getOrCreate(String(i), () => tile);
  }

  assert.equal(cache.size, 64);
  assert.equal(cache.getOrCreate("99", noRaster), tile);
});

it("keeps the first 64 hits on repeated scans and makes room for another scene", () => {
  const cache = new RasterCache<typeof tile>(2, 100);
  for (const scene of ["a", "b"]) {
    const keys = Array.from({ length: 65 }, (_, i) => scene + i);
    assert.deepEqual(frame(cache, keys), keys);
    assert.deepEqual(frame(cache, keys), [scene + 64]);
  }
});

function maskMissesOnSecondFrame(count: number, raster = tile): string[] {
  const { masks } = createRenderCache();
  const keys = Array.from({ length: count }, (_, i) => String(i));
  frame(masks, keys, raster);
  return frame(masks, keys, raster);
}

it("reuses up to 128 small cutout masks between frames", () => {
  assert.deepEqual(maskMissesOnSecondFrame(129), ["128"]);
});

it("limits full-size cutout masks to 24 within the pixel budget", () => {
  assert.deepEqual(maskMissesOnSecondFrame(25, { width: 800, height: 500 }), ["24"]);
});

it("keeps a repeated texture even when all earlier rasters filled the frame budget", () => {
  const cache = new RasterCache<typeof tile>(10, 1);
  const dust = Array.from({ length: 10 }, (_, i) => `dust${i}`);
  const layers = [...dust, ...Array<string>(5).fill("frost")];
  assert.deepEqual(frame(cache, layers), [...dust, "frost", "frost"]);
  assert.deepEqual(frame(cache, layers), ["dust9"]);
  assert.deepEqual(frame(cache, layers), ["dust9"]);
  assert.equal(cache.size, 10);
});

it("recognizes interleaved repeats and makes room for a different scene", () => {
  const cache = new RasterCache<typeof tile>(2, 1);
  const keys = ["a", "b", "c", "d", "c", "d", "c", "d"];
  assert.deepEqual(frame(cache, keys), keys.slice(0, 6));
  assert.deepEqual(frame(cache, keys), ["a", "b"]);
  assert.deepEqual(frame(cache, ["e", "f"]), ["e", "f"]);
  assert.deepEqual(frame(cache, ["e", "f"]), []);
});

it("lets a frequent texture outrank earlier pairs without churning equal priorities", () => {
  const cache = new RasterCache<typeof tile>(2, 1);
  const keys = ["a", "b", "c", "c", "d", "d", ...Array<string>(32).fill("a")];
  const first = frame(cache, keys);
  assert.ok(first.filter((key) => key === "a").length <= 3);
  assert.deepEqual(frame(cache, keys), ["b", "d", "d"]);
  assert.deepEqual(frame(cache, keys), ["b", "d", "d"]);
});

it("remembers a texture that was used before being displaced in the same frame", () => {
  const cache = new RasterCache<typeof tile>(2, 1);
  const keys = ["a", "b", "c", "c", "b"];
  frame(cache, keys);
  assert.deepEqual(frame(cache, keys), ["a"]);
});

it("counts repeated hits once and rejects oversized additions before evicting anything", () => {
  const cache = new RasterCache<typeof tile>(2, 100);
  const put = (key: string, width: number) => cache.getOrCreate(key, () => ({ width, height: 10 }));

  put("old", 3);
  put("a", 8);
  put("b", 8);
  cache.beginFrame();
  put("a", 8);
  put("b", 8);
  put("a", 8);

  put("too large", 5);
  assert.equal(cache.getOrCreate("too large", noRaster), undefined);
  assert.equal(cache.size, 3);
  put("fits", 4);
  assert.equal(cache.getOrCreate("old", noRaster), undefined);
  assert.equal(cache.getOrCreate("fits", noRaster)?.width, 4);
});

it("forgets the pixel cost and reuse history on clear", () => {
  const cache = new RasterCache<typeof tile>(1, 2);
  frame(cache, ["a", "a", "b", "c"]);
  cache.clear();
  assert.equal(cache.size, 0);
  assert.deepEqual(frame(cache, ["a", "b"]), ["a", "b"]);
  assert.deepEqual(frame(cache, ["a", "b"]), []);
});

it("retries a failed raster without evicting a working one", () => {
  const cache = new RasterCache<typeof tile>(1, 1);
  frame(cache, ["old"]);
  cache.beginFrame();
  assert.equal(cache.getOrCreate("new", noRaster), undefined);
  assert.equal(cache.getOrCreate("old", noRaster), tile);
  assert.deepEqual(frame(cache, ["new"]), ["new"]);
  assert.deepEqual(frame(cache, ["new"]), []);
});
