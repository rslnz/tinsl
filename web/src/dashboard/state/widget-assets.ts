import type { EditorWidget } from "@tinsl/shared";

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

export function appendWidgetAssets(
  widget: EditorWidget,
  ids: readonly string[],
  effectIds?: readonly string[],
): EditorWidget {
  if (!ids.length) return widget;

  const { config } = widget;
  if (config.type === "snow") {
    if (effectIds) return widget;

    const patch = appendedPool(config.flakeShapes, "dot", config.assets, config.poolOrder, ids);
    return { ...widget, config: { ...config, ...patch } };
  }

  const selected = new Set(effectIds);
  if (!selected.size) return widget;

  const target = config.tracks
    .flatMap((track) => track.effects)
    .find((effect) => effect.id === effectIds?.[0]);
  if (!target) return widget;

  const patch = appendedPool(target.bulbShapes, "classic", target.assets, target.poolOrder, ids);
  const tracks = config.tracks.map((track) => ({
    ...track,
    effects: track.effects.map((effect) =>
      selected.has(effect.id) ? { ...effect, ...patch } : effect,
    ),
  }));

  return { ...widget, config: { ...config, tracks } };
}
