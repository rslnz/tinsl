import { isRecord } from "./guards.js";
import type { WidgetConfig } from "./schema.js";

export function isUrlRef(ref: unknown): boolean {
  return typeof ref === "string" && /^https?:\/\//i.test(ref);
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

  if (isRecord(node.segmentOverrides)) {
    for (const entry of Object.values(node.segmentOverrides)) walkWidgetNodes(entry, visit);
  }
}

function collectAssets(widget: WidgetConfig, match: (item: string) => boolean): string[] {
  const found = new Set<string>();

  walkWidgetNodes(widget, (node) => {
    if (!Array.isArray(node.assets)) return;
    for (const item of node.assets) {
      if (typeof item === "string" && match(item)) found.add(item);
    }
  });

  return [...found];
}

export function collectWidgetUrls(widget: WidgetConfig): string[] {
  return collectAssets(widget, isUrlRef);
}

export function localAssetIds(widget: WidgetConfig): string[] {
  return collectAssets(widget, (item) => Boolean(item) && !isUrlRef(item));
}
