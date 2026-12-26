import assert from "node:assert/strict";
import { it } from "node:test";
import { decodeGifJs } from "./gif-decoder.js";

function twoFrames(width: number, left: number): ArrayBuffer {
  const size = [width & 255, width >> 8, 1, 0];
  const header = [...Buffer.from("GIF89a"), ...size, 128, 0, 0, 255, 0, 0, 0, 0, 255];
  const pixel = [44, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 68, 1, 0];
  const second = pixel.slice();
  second[1] = left;
  return Uint8Array.from([...header, ...pixel, ...second, 59]).buffer;
}

it("rejects oversized GIF screens before allocating the composition", () => {
  assert.equal(decodeGifJs(twoFrames(4097, 0)), null);
});

it("does not count GIF frames outside the logical screen", () => {
  assert.equal(decodeGifJs(twoFrames(1, 1)), null);
});
