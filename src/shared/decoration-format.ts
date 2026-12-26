// Independent of the backup, OBS transport and IndexedDB versions.
export const DECORATION_VERSION = 2;

export interface DecorationFormat {
  schemaVersion?: number;
}

export function supportsDecorations(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  // v2 adds optional group visibility. A v1 document has no hidden groups.
  // Both versions still have to pass the project or widget validator.
  return (
    !("schemaVersion" in value) ||
    value.schemaVersion === undefined ||
    value.schemaVersion === 1 ||
    value.schemaVersion === DECORATION_VERSION
  );
}

export class UnsupportedDecorations extends Error {
  constructor(message = "Unsupported decoration format. Update tinsl and try again.") {
    super(message);
  }
}

export function checkDecorations(value: unknown) {
  if (value && typeof value === "object" && !supportsDecorations(value))
    throw new UnsupportedDecorations();
}

// The v1 → v2 migration is additive. Preserve every setting, including legacy
// containment and visibility written by unversioned development builds.
export function versioned<T extends object>(value: T): T & { schemaVersion: number } {
  checkDecorations(value);
  return { ...value, schemaVersion: DECORATION_VERSION };
}
