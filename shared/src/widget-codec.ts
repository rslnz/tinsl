import { type FramePads, isRecord, isWidgetConfig, type WidgetConfig } from "./widget-schema.js";

export function isUrlRef(ref: unknown): ref is string {
  return typeof ref === "string" && /^https?:\/\//i.test(ref);
}

function walkWidgetNodes(node: unknown, visit: (rec: Record<string, unknown>) => void): void {
  if (!isRecord(node)) {
    return;
  }

  visit(node);

  if (Array.isArray(node.tracks)) {
    for (const track of node.tracks) walkWidgetNodes(track, visit);
  }

  if (Array.isArray(node.layers)) {
    for (const layer of node.layers) walkWidgetNodes(layer, visit);
  }

  if (Array.isArray(node.effects)) {
    for (const effect of node.effects) walkWidgetNodes(effect, visit);
  }

  if (isRecord(node.sideOverrides)) {
    for (const ov of Object.values(node.sideOverrides)) walkWidgetNodes(ov, visit);
  }
}

function cleanNodeAssets(obj: Record<string, unknown>): void {
  if (obj.asset !== undefined && !isUrlRef(obj.asset)) delete obj.asset;
  if (obj.treeImage !== undefined && !isUrlRef(obj.treeImage)) delete obj.treeImage;
  if (obj.itemColors !== undefined) delete obj.itemColors;
  if (!obj.seed) delete obj.seed;

  if (Array.isArray(obj.assets)) {
    const filtered = obj.assets.filter(isUrlRef);
    if (filtered.length > 0) obj.assets = filtered;
    else delete obj.assets;
  }

  if (Array.isArray(obj.customOrnaments) && obj.customOrnaments.length === 0) {
    delete obj.customOrnaments;
  }
}

function pruneEmptyOverrides(obj: Record<string, unknown>): void {
  if (!isRecord(obj.sideOverrides)) return;

  for (const [key, val] of Object.entries(obj.sideOverrides)) {
    if (!isRecord(val) || Object.keys(val).length === 0) {
      delete obj.sideOverrides[key];
    }
  }

  if (Object.keys(obj.sideOverrides).length === 0) {
    delete obj.sideOverrides;
  }
}

export function encodeWidgetUrl(widget: WidgetConfig, padsOverride?: FramePads | null): string {
  const clean = structuredClone(widget) as unknown as Record<string, unknown>;
  delete clean.preview;

  if (clean.type === "frame" || clean.type === "decor" || clean.type === "canvas") {
    if (padsOverride) clean.pads = padsOverride;
    delete clean.pad;
    delete clean.autoPad;
    delete clean.groups;
  }

  if (Array.isArray(clean.tracks)) {
    clean.tracks = visibleLayers(clean.tracks);
  }

  if (Array.isArray(clean.layers)) {
    clean.layers = visibleLayers(clean.layers);
  }

  if (Array.isArray(clean.effects)) {
    clean.effects = clean.effects.filter((e) => isRecord(e) && e.visible !== false);
  }

  walkWidgetNodes(clean, (rec) => {
    cleanNodeAssets(rec);
    pruneEmptyOverrides(rec);
  });

  const bytes = new TextEncoder().encode(JSON.stringify(clean));
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);

  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function visibleLayers(layers: unknown[]): Record<string, unknown>[] {
  return layers
    .filter(isRecord)
    .filter((layer) => layer.visible !== false)
    .map((layer) => {
      const { groupId: _groupId, ...clean } = layer;
      if (clean.type !== "snow") {
        clean.effects = Array.isArray(clean.effects)
          ? clean.effects.filter((effect) => isRecord(effect) && effect.visible !== false)
          : [];
      }

      return clean;
    });
}

export function decodeWidgetParam(hash: string, search: string): WidgetConfig | null {
  const hashMatch = hash.match(/(?:^#|&)w=([A-Za-z0-9_-]+)/);
  const queryW = new URLSearchParams(search).get("w");
  const raw = hashMatch?.[1] || queryW;
  if (!raw) return null;

  try {
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));

    return isWidgetConfig(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function collectWidgetUrls(widget: WidgetConfig): string[] {
  const urls = new Set<string>();

  walkWidgetNodes(widget, (node) => {
    if (isUrlRef(node.asset)) urls.add(node.asset);
    if (isUrlRef(node.treeImage)) urls.add(node.treeImage);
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
