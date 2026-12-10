import { useCallback, useEffect, useRef, useState } from "react";
import {
  decodeAnimatedImage,
  type ImageMap,
  type LoadedImage,
  loadExternalImage,
  WidgetCanvas,
} from "../renderer/index.js";
import {
  collectWidgetUrls,
  decodeWidgetParam,
  isWidgetConfig,
  type WidgetConfig,
} from "../shared/index.js";
import { useLiveWidget } from "./use-live-widget.js";

function parseCurrentWidget(): WidgetConfig | null {
  return decodeWidgetParam(window.location.hash, window.location.search);
}

async function loadDataUrlImage(id: string, dataUrl: string): Promise<LoadedImage> {
  const image = await new Promise<LoadedImage>((resolve, reject) => {
    const img = new Image() as LoadedImage;
    img._id = id;
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });

  try {
    const blob = await (await fetch(dataUrl)).blob();
    image._gif = await decodeAnimatedImage(await blob.arrayBuffer(), blob.type);
  } catch {
    // Static image fallback for browsers without animated image support.
  }

  return image;
}

export function WidgetPage() {
  const [widget, setWidget] = useState<WidgetConfig | null>(() => parseCurrentWidget());
  const [hash, setHash] = useState(() => location.hash);
  const [images, setImages] = useState<ImageMap>({});
  const liveAssetUrls = useRef(new Map<string, string>());

  const setLiveAssets = useCallback((assets: Record<string, string>) => {
    for (const [id, url] of Object.entries(assets)) {
      if (liveAssetUrls.current.get(id) === url) continue;

      liveAssetUrls.current.set(id, url);
      loadDataUrlImage(id, url)
        .then((img) => {
          if (liveAssetUrls.current.get(id) === url) {
            setImages((previous) => ({ ...previous, [id]: img }));
          }
        })
        .catch(() => {
          if (liveAssetUrls.current.get(id) === url) liveAssetUrls.current.delete(id);
        });
    }
  }, []);

  useLiveWidget(hash, setWidget, setLiveAssets);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    const onHashChange = () => {
      setHash(location.hash);
      liveAssetUrls.current.clear();
      setImages({});
      setWidget(parseCurrentWidget());
    };

    const onMessage = (e: MessageEvent) => {
      const msg = e.data as {
        type?: string;
        payload?: { widget?: unknown; images?: Record<string, string> };
      } | null;
      if (msg?.type !== "tinsl:load" || !isWidgetConfig(msg.payload?.widget)) return;

      setWidget(msg.payload.widget);
      const embedded = msg.payload.images ?? {};
      for (const [id, dataUrl] of Object.entries(embedded)) {
        loadDataUrlImage(id, dataUrl)
          .then((img) => setImages((prev) => ({ ...prev, [id]: img })))
          .catch(() => {
            // Ignore malformed embedded image
          });
      }
    };

    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("message", onMessage);
    if (window.parent !== window) {
      window.parent.postMessage({ type: "tinsl:ready" }, "*");
    }

    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  useEffect(() => {
    if (!widget) return;
    const urls = collectWidgetUrls(widget);
    if (!urls.length) return;

    let cancelled = false;
    for (const url of urls) {
      loadExternalImage(url, () => {
        if (!cancelled) setImages((prev) => ({ ...prev }));
      })
        .then((img) => {
          if (!cancelled) setImages((prev) => ({ ...prev, [url]: img }));
        })
        .catch(() => {
          // Ignore broken external URLs so the rest of the overlay keeps rendering
        });
    }

    return () => {
      cancelled = true;
    };
  }, [widget]);

  if (!widget) return null;

  return <WidgetCanvas widget={widget} images={images} />;
}
