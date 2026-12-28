function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

async function sameBlob(a: Blob, b: Blob): Promise<boolean> {
  if (a.type !== b.type || a.size !== b.size) return false;
  if (
    a instanceof File &&
    b instanceof File &&
    (a.name !== b.name || a.lastModified !== b.lastModified)
  )
    return false;

  const chunk = 1024 * 1024;
  for (let offset = 0; offset < a.size; offset += chunk) {
    const [left, right] = await Promise.all([
      a.slice(offset, offset + chunk).arrayBuffer(),
      b.slice(offset, offset + chunk).arrayBuffer(),
    ]);
    if (!sameBytes(new Uint8Array(left), new Uint8Array(right))) return false;
  }

  return true;
}

type Compare = (left: unknown, right: unknown) => boolean;

function compareFields(a: object, b: object, compare: Compare): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
  } else if (Object.getPrototypeOf(a) !== Object.prototype) return false;

  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && compare(Reflect.get(a, key), Reflect.get(b, key)))
  );
}

function compareObjects(a: object, b: object, compare: Compare): boolean {
  if (a instanceof ArrayBuffer && b instanceof ArrayBuffer)
    return sameBytes(new Uint8Array(a), new Uint8Array(b));
  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b))
    return (
      a.byteOffset === b.byteOffset && a.byteLength === b.byteLength && compare(a.buffer, b.buffer)
    );

  return compareNonBinary(a, b, compare);
}

function compareNonBinary(a: object, b: object, compare: Compare): boolean {
  if (a instanceof Date && b instanceof Date) return Object.is(a.getTime(), b.getTime());
  if (a instanceof RegExp && b instanceof RegExp)
    return a.source === b.source && a.flags === b.flags;
  if (a instanceof Error && b instanceof Error)
    return (
      a.name === b.name &&
      a.message === b.message &&
      a.stack === b.stack &&
      compare(a.cause, b.cause)
    );

  if (a instanceof Map && b instanceof Map) return compare([...a], [...b]);
  if (a instanceof Set && b instanceof Set) return compare([...a], [...b]);
  return compareFields(a, b, compare);
}

// IndexedDB structured clones can contain binary attachments invisible to JSON.stringify.
export async function sameStoredValue(a: unknown, b: unknown): Promise<boolean> {
  const seen = new Map<object, object>();
  const matched = new Set<object>();
  const blobs: [Blob, Blob][] = [];

  function compare(left: unknown, right: unknown): boolean {
    if (Object.is(left, right)) return true;
    if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
    if (Object.getPrototypeOf(left) !== Object.getPrototypeOf(right)) return false;
    if (seen.has(left)) return seen.get(left) === right;
    if (matched.has(right)) return false;
    seen.set(left, right);
    matched.add(right);

    if (left instanceof Blob && right instanceof Blob) {
      blobs.push([left, right]);
      return true;
    }

    return compareObjects(left, right, compare);
  }

  if (!compare(a, b)) return false;
  for (const [left, right] of blobs) {
    if (!(await sameBlob(left, right))) return false;
  }

  return true;
}
