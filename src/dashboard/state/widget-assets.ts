import { type EditorWidget, isDecorTrack } from "../../shared/index.js";

function appendedPool(
  shapes: readonly string[] | undefined,
  defaultShape: string,
  existing: readonly string[] | undefined,
  order: readonly string[] | undefined,
  ids: readonly string[],
) {
  const assets = existing ?? [];
  const base = order ?? [
    ...(shapes ?? (assets.length ? [] : [defaultShape])).map((shape) => `s:${shape}`),
    ...assets.map((id) => `a:${id}`),
  ];

  return { assets: [...assets, ...ids], poolOrder: [...base, ...ids.map((id) => `a:${id}`)] };
}

function appendAtmosphereAssets(
  widget: EditorWidget,
  id: string,
  ids: readonly string[],
): EditorWidget {
  const { config } = widget;
  const layer = config.layers.find((layer) => layer.id === id);
  if (!layer || isDecorTrack(layer)) return widget;

  const patch = appendedPool(layer.flakeShapes, "dot", layer.assets, layer.poolOrder, ids);
  const layers = config.layers.map((candidate) =>
    candidate === layer ? { ...layer, ...patch } : candidate,
  );
  return { ...widget, config: { ...config, layers } };
}

export type AssetTarget = { effectIds: readonly string[] } | { atmosphereId: string };

export function appendWidgetAssets(
  widget: EditorWidget,
  ids: readonly string[],
  target: AssetTarget,
): EditorWidget {
  if (!ids.length) return widget;
  if ("atmosphereId" in target) return appendAtmosphereAssets(widget, target.atmosphereId, ids);

  const { config } = widget;
  const selected = new Set(target.effectIds);
  if (!selected.size) return widget;

  const effect = config.layers
    .filter(isDecorTrack)
    .flatMap((track) => track.effects)
    .find((item) => item.id === target.effectIds[0]);
  if (!effect) return widget;

  const patch = appendedPool(effect.bulbShapes, "classic", effect.assets, effect.poolOrder, ids);
  const layers = config.layers.map((layer) =>
    isDecorTrack(layer)
      ? {
          ...layer,
          effects: layer.effects.map((effect) =>
            selected.has(effect.id) ? { ...effect, ...patch } : effect,
          ),
        }
      : layer,
  );

  return { ...widget, config: { ...config, layers } };
}
