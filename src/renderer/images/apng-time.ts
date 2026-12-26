function* pngChunks(buf: ArrayBuffer) {
  const data = new DataView(buf);
  if (buf.byteLength < 8 || data.getUint32(0) !== 0x89504e47 || data.getUint32(4) !== 0x0d0a1a0a)
    return;

  let animation = false;
  for (let offset = 8; offset + 12 <= buf.byteLength; ) {
    const length = data.getUint32(offset);
    const start = offset + 8;
    offset = start + length + 4;
    if (offset > buf.byteLength) return;
    const type = String.fromCharCode(...new Uint8Array(buf, start - 4, 4));
    if (type === "acTL") animation = true;
    if (!animation && type === "IDAT") return;
    if (!["acTL", "fcTL", "IEND"].includes(type)) continue;
    yield { type, body: new DataView(buf, start, length) };
  }
}

function delayMicros(body: DataView) {
  const numerator = body.getUint16(20);
  const denominator = body.getUint16(22) || 100;
  return (numerator * 1e6) / denominator;
}

// Some WebCodecs implementations round PNG delays down to whole milliseconds.
// Read only timing metadata. The browser still decodes and composites the frames.
export function apngDelays(buf: ArrayBuffer): number[] | undefined {
  let count: number | undefined;
  const delays: number[] = [];
  for (const { type, body } of pngChunks(buf)) {
    switch (type) {
      case "acTL":
        if (body.byteLength !== 8 || count) return;
        count = body.getUint32(0);
        break;
      case "fcTL": {
        if (!count || body.byteLength !== 26 || delays.length >= count) return;
        delays.push(delayMicros(body));
        break;
      }

      case "IEND":
        return delays.length === count ? delays : undefined;
    }
  }
}
