import { versioned } from "../shared/decoration-format.js";
import { type FramePads, isDecorTrack, type WidgetConfig } from "../shared/index.js";

export function sanitizeForExport(widget: WidgetConfig, pads: FramePads): WidgetConfig {
  const clean = structuredClone(widget) as WidgetConfig & {
    preview?: unknown;
    autoPad?: unknown;
  };
  delete clean.preview;
  delete clean.autoPad;

  clean.pads = pads;
  clean.layers = clean.layers
    .filter((layer) => layer.visible !== false)
    .map((layer) =>
      isDecorTrack(layer)
        ? { ...layer, effects: layer.effects.filter((effect) => effect.visible !== false) }
        : layer,
    );

  return versioned(clean);
}
