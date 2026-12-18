import { useCallback, useEffect, useRef, useState } from "react";
import {
  collectWidgetUrls,
  isUrlRef,
  localAssetIds,
  type WidgetConfig,
} from "../../shared/index.js";
import {
  disposeImage,
  type ImageMap,
  type LoadedImage,
  loadDataUrlImage,
  loadExternalImage,
} from "./animated-image.js";

type ReadFile = (id: string) => Promise<LoadedImage>;

interface Asset {
  url: string;
  image?: LoadedImage;
}

function imageUrls(
  widget: WidgetConfig | undefined,
  embedded: Record<string, string>,
  active: Map<string, Asset>,
  read?: ReadFile,
) {
  const urls = new Map<string, string>();
  if (!widget) return urls;

  for (const url of collectWidgetUrls(widget)) urls.set(url, url);
  for (const id of localAssetIds(widget)) {
    const url = embedded[id] ?? active.get(id)?.url ?? (read ? id : undefined);
    if (typeof url === "string") urls.set(id, url);
  }

  return urls;
}

function loadImage(
  active: Map<string, Asset>,
  id: string,
  url: string,
  refresh: () => void,
  read?: ReadFile,
) {
  const asset: Asset = { url };
  active.set(id, asset);
  const loaded = (image: LoadedImage) => {
    if (active.get(id) !== asset) return disposeImage(image);
    asset.image = image;
    refresh();
  };

  const pending = isUrlRef(id)
    ? loadExternalImage(url, loaded)
    : read && !url.startsWith("data:image/")
      ? read(id)
      : loadDataUrlImage(url, id);
  pending.then(loaded).catch(() => {
    if (active.get(id) === asset) active.delete(id);
  });
}

export function useWidgetImages(read?: ReadFile) {
  const [images, setImages] = useState<ImageMap>({});
  const assets = useRef(new Map<string, Asset>());

  useEffect(() => {
    const active = assets.current;
    return () => {
      for (const asset of active.values()) disposeImage(asset.image);
      active.clear();
    };
  }, []);

  // A new revision can arrive while a previous one is still loading the same image.
  const sync = useCallback(
    (widget?: WidgetConfig, embedded: Record<string, string> = {}) => {
      const active = assets.current;
      const urls = imageUrls(widget, embedded, active, read);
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
        if (!active.has(id)) loadImage(active, id, url, refresh, read);
      }
    },
    [read],
  );

  return { images, sync };
}
