import { isRecord, type WidgetConfig } from "./widget-schema.js";

export function isUrlRef(ref: unknown): ref is string {
  return typeof ref === "string" && /^https?:\/\//i.test(ref);
}

function walkOverrides(value: unknown, visit: (rec: Record<string, unknown>) => void): void {
  if (!isRecord(value)) return;

  for (const entry of Object.values(value)) walkWidgetNodes(entry, visit);
}

function walkWidgetNodes(node: unknown, visit: (rec: Record<string, unknown>) => void): void {
  if (!isRecord(node)) return;

  visit(node);

  if (Array.isArray(node.layers)) {
    for (const layer of node.layers) walkWidgetNodes(layer, visit);
  }

  if (Array.isArray(node.effects)) {
    for (const effect of node.effects) walkWidgetNodes(effect, visit);
  }

  walkOverrides(node.segmentOverrides, visit);
}

export function collectWidgetUrls(widget: WidgetConfig): string[] {
  const urls = new Set<string>();

  walkWidgetNodes(widget, (node) => {
    if (isUrlRef(node.asset)) urls.add(node.asset);

    if (Array.isArray(node.assets)) {
      for (const item of node.assets) {
        if (isUrlRef(item)) urls.add(item);
      }
    }
  });

  return [...urls];
}

export function localAssetIds(widget: WidgetConfig): string[] {
  const ids = new Set<string>();

  walkWidgetNodes(widget, (node) => {
    if (typeof node.asset === "string" && node.asset && !isUrlRef(node.asset)) {
      ids.add(node.asset);
    }

    if (Array.isArray(node.assets)) {
      for (const item of node.assets) {
        if (typeof item === "string" && item && !isUrlRef(item)) {
          ids.add(item);
        }
      }
    }
  });

  return [...ids];
}
