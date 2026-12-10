import type { FramePads, WidgetConfig } from "@tinsl/shared";

export function sanitizeForExport(widget: WidgetConfig, pads: FramePads): WidgetConfig {
  const clean = structuredClone(widget) as WidgetConfig & {
    preview?: unknown;
    autoPad?: unknown;
  };
  delete clean.preview;
  delete clean.autoPad;

  if (clean.type === "decor" || clean.type === "frame") {
    clean.pads = pads;
    delete clean.pad;
    if (Array.isArray(clean.tracks)) {
      clean.tracks = clean.tracks
        .filter((t) => t.visible !== false)
        .map((t) => ({
          ...t,
          effects: t.effects.filter((e) => e.visible !== false),
        }));
    }
    if (Array.isArray(clean.effects)) {
      clean.effects = clean.effects.filter((e) => e.visible !== false);
    }
  }
  return clean;
}
