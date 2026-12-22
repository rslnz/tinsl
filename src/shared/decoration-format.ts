// Independent of the backup, OBS transport and IndexedDB versions.
export const DECORATION_VERSION = 1;

export interface DecorationFormat {
  schemaVersion?: number;
}

export function supportsDecorations(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  // Unmarked v1 data must still pass the complete project or widget validator.
  return (
    !("schemaVersion" in value) ||
    value.schemaVersion === undefined ||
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
