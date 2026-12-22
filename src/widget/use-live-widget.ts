import { useEffect } from "react";
import { decryptLiveWidget, importLiveWidgetKey } from "../live/crypto.js";
import {
  isLiveWidgetChunk,
  isLiveWidgetEnvelope,
  LIVE_WIDGET_EVENT,
  type LiveWidgetChunk,
  type LiveWidgetSnapshot,
  localAssetIds,
  type WidgetConfig,
} from "../shared/index.js";
import { LiveChunks } from "./live-chunks.js";
import { loadLiveWidget, saveLiveWidget } from "./live-widget-store.js";

function selectAssets(
  widget: WidgetConfig,
  assets: Record<string, string>,
): Record<string, string> | null {
  const images: Record<string, string> = {};
  for (const id of localAssetIds(widget)) {
    const image = assets[id];
    if (!image) return null;
    images[id] = image;
  }

  return images;
}

export function useLiveWidget(
  hash: string,
  receive: (widget: WidgetConfig, images: Record<string, string>) => void,
): void {
  useEffect(() => {
    const params = new URLSearchParams(hash.slice(1));
    const id = params.get("live");
    const encodedKey = params.get("key");
    if (!id || !encodedKey) return;

    let active = true;
    const key = importLiveWidgetKey(encodedKey).catch(() => null);
    const chunks = new LiveChunks();
    const apply = snapshotReceiver(() => active && location.hash === hash, receive);
    const acceptChunk = (chunk: LiveWidgetChunk) => (chunk.id === id ? chunks.accept(chunk) : null);

    const onUpdate = (event: Event) => {
      const detail: unknown = (event as CustomEvent<unknown>).detail;
      const envelope = isLiveWidgetChunk(detail) ? acceptChunk(detail) : detail;
      if (!isLiveWidgetEnvelope(envelope) || envelope.id !== id) return;

      void key
        .then((value) => (value ? decryptLiveWidget(value, envelope) : null))
        .then((snapshot) => {
          if (snapshot) apply(snapshot);
        })
        .catch(() => {});
    };

    window.addEventListener(LIVE_WIDGET_EVENT, onUpdate);

    void loadLiveWidget(id)
      .then((snapshot) => {
        if (snapshot) apply(snapshot);
      })
      .catch(() => {});

    return () => {
      active = false;
      window.removeEventListener(LIVE_WIDGET_EVENT, onUpdate);
    };
  }, [hash, receive]);
}

function snapshotReceiver(active: () => boolean, receive: Parameters<typeof useLiveWidget>[1]) {
  let revision = -1;

  let assets: Record<string, string> = {};
  let pending: LiveWidgetSnapshot | null = null;

  return (snapshot: LiveWidgetSnapshot) => {
    if (!active()) return;

    if (snapshot.revision <= revision) return;
    // An older snapshot can supply missing images for a newer delta.
    assets =
      pending && snapshot.revision < pending.revision
        ? { ...snapshot.images, ...assets }
        : { ...assets, ...snapshot.images };
    if (!pending || snapshot.revision > pending.revision) {
      pending = snapshot;
    }

    const images = selectAssets(pending.widget, assets);
    if (!images) return;

    assets = images;
    revision = pending.revision;
    const complete = { ...pending, images };
    pending = null;

    receive(complete.widget, images);
    void saveLiveWidget(complete).catch(() => {});
  };
}
