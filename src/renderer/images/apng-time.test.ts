import assert from "node:assert/strict";
import { it } from "node:test";
import { apngDelays } from "./apng-time.js";

function chunk(type: string, data: Buffer) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length);
  header.write(type, 4);
  return Buffer.concat([header, data, Buffer.alloc(4)]);
}

function control(numerator: number, denominator: number) {
  const data = Buffer.alloc(26);
  data.writeUInt16BE(numerator, 20);
  data.writeUInt16BE(denominator, 22);
  return chunk("fcTL", data);
}

function png(count: number, ...frames: Buffer[]) {
  const animation = Buffer.alloc(8);
  animation.writeUInt32BE(count);

  return Uint8Array.from(
    Buffer.concat([
      Buffer.from("89504e470d0a1a0a", "hex"),
      chunk("tEXt", Buffer.alloc(120)),
      chunk("acTL", animation),
      ...frames,
      chunk("IEND", Buffer.alloc(0)),
    ]),
  ).buffer;
}

it("keeps fractional APNG delays beyond the first metadata block", () => {
  const data = png(3, control(1, 60), control(1, 144), control(2, 0));
  assert.deepEqual(apngDelays(data), [1e6 / 60, 1e6 / 144, 20_000]);
});

it("ignores incomplete frame timing instead of applying it to the wrong frames", () => {
  const data = png(2, control(1, 60), control(1, 60));
  assert.equal(apngDelays(data.slice(0, -19)), undefined);
  assert.equal(apngDelays(png(1, control(1, 60), control(1, 60))), undefined);
});
