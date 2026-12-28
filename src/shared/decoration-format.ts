// Independent of the backup, OBS transport and IndexedDB versions.
export const DECORATION_VERSION = 2;

export interface DecorationFormat {
  schemaVersion?: number;
}

export function supportsDecorations(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  // A supported version still needs project or widget validation.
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

export function versioned<T extends object>(value: T): T & { schemaVersion: number } {
  checkDecorations(value);
  return { ...value, schemaVersion: DECORATION_VERSION };
}
