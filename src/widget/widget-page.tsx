import { useCallback, useEffect, useRef, useState } from "react";
import {
  disposeImage,
  type ImageMap,
  type LoadedImage,
  loadDataUrlImage,
  loadExternalImage,
  WidgetCanvas,
} from "../renderer/index.js";
import {
  collectWidgetUrls,
  isUrlRef,
  isWidgetConfig,
  localAssetIds,
  type WidgetConfig,
} from "../shared/index.js";
import { useLiveWidget } from "./use-live-widget.js";

interface Asset {
  url: string;
  image?: LoadedImage;
}

function imageUrls(
  widget: WidgetConfig | undefined,
  embedded: Record<string, string>,
  active: Map<string, Asset>,
) {
  const urls = new Map<string, string>();
  if (!widget) return urls;

  for (const url of collectWidgetUrls(widget)) urls.set(url, url);
  for (const id of localAssetIds(widget)) {
    const url = embedded[id] ?? active.get(id)?.url;
    if (typeof url === "string") urls.set(id, url);
  }

  return urls;
}

function loadImage(active: Map<string, Asset>, id: string, url: string, refresh: () => void) {
  const asset: Asset = { url };
  active.set(id, asset);
  const loaded = (image: LoadedImage) => {
    if (active.get(id) !== asset) return disposeImage(image);
    asset.image = image;
    refresh();
  };

  const pending = isUrlRef(id) ? loadExternalImage(url, loaded) : loadDataUrlImage(url, id);
  pending.then(loaded).catch(() => {
    if (active.get(id) === asset) active.delete(id);
  });
}

function useWidgetImages() {
  const [images, setImages] = useState<ImageMap>({});
  const assets = useRef(new Map<string, Asset>());

  // A new revision can arrive while a previous one is still loading the same image.
  const sync = useCallback((widget?: WidgetConfig, embedded: Record<string, string> = {}) => {
    const active = assets.current;
    const urls = imageUrls(widget, embedded, active);
    const refresh = () => {
      const next: ImageMap = {};
      for (const [id, asset] of active) next[id] = asset.image;
      setImages(next);
    };

    let changed = false;
    for (const [id, asset] of active) {
      if (urls.get(id) === asset.url) continue;
      active.delete(id);
      disposeImage(asset.image);
      changed = true;
    }

    if (changed) refresh();

    for (const [id, url] of urls) {
      if (!active.has(id)) loadImage(active, id, url, refresh);
    }
  }, []);

  return { images, sync };
}

export function WidgetPage() {
  const [widget, setWidget] = useState<WidgetConfig | null>(null);
  const [hash, setHash] = useState(() => location.hash);
  const { images, sync } = useWidgetImages();

  const apply = useCallback(
    (next: WidgetConfig, embedded?: Record<string, string>) => {
      sync(next, embedded);
      setWidget(next);
    },
    [sync],
  );

  useLiveWidget(hash, apply);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    const onHashChange = () => {
      setHash(location.hash);
      sync();
      setWidget(null);
    };

    const onMessage = (e: MessageEvent) => {
      if (window.parent !== window && e.source !== window.parent) return;

      const msg = e.data as {
        type?: string;
        payload?: { widget?: unknown; images?: Record<string, string> };
      } | null;
      if (msg?.type !== "tinsl:load" || !isWidgetConfig(msg.payload?.widget)) return;

      apply(msg.payload.widget, msg.payload.images);
    };

    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("message", onMessage);
    if (window.parent !== window) {
      window.parent.postMessage({ type: "tinsl:ready" }, "*");
    }

    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("message", onMessage);
      sync();
    };
  }, [apply, sync]);

  if (!widget) return null;

  return <WidgetCanvas widget={widget} images={images} />;
}
