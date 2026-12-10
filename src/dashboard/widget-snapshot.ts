import {
  autoFramePads,
  type EditorWidget,
  type FramePads,
  isDecorTrack,
  type WidgetConfig,
} from "../shared/index.js";

export function sanitizeForExport(widget: WidgetConfig, pads: FramePads): WidgetConfig {
  const clean = structuredClone(widget) as WidgetConfig & {
    preview?: unknown;
    autoPad?: unknown;
  };
  delete clean.preview;
  delete clean.autoPad;

  if (clean.type === "canvas") {
    clean.pads = pads;
    clean.layers = clean.layers
      .filter((layer) => layer.visible !== false)
      .map((layer) =>
        isDecorTrack(layer)
          ? { ...layer, effects: layer.effects.filter((effect) => effect.visible !== false) }
          : layer,
      );
  }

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

export function widgetSize({ config, size, allowOverflow }: EditorWidget) {
  const { w, h } = size;
  const pads: FramePads = allowOverflow
    ? autoFramePads({ tracks: config.layers.filter(isDecorTrack) }, w, h)
    : [0, 0, 0, 0];
  return { pads, width: w + pads[1] + pads[3], height: h + pads[0] + pads[2] };
}
