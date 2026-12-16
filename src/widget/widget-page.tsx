import { useCallback, useEffect, useRef, useState } from "react";
import {
  disposeImage,
  type ImageMap,
  type LoadedImage,
  loadDataUrlImage,
  loadExternalImage,
  WidgetCanvas,
} from "../renderer/index.js";
import { collectWidgetUrls, isWidgetConfig, type WidgetConfig } from "../shared/index.js";
import { useLiveWidget } from "./use-live-widget.js";

export function WidgetPage() {
  const [widget, setWidget] = useState<WidgetConfig | null>(null);
  const [hash, setHash] = useState(() => location.hash);
  const [images, setImages] = useState<ImageMap>({});
  const imagesRef = useRef<ImageMap>({});
  const liveAssetUrls = useRef(new Map<string, string>());
  const loadedUrls = useRef(new Set<string>());

  const putImage = useCallback((key: string, img: LoadedImage) => {
    setImages((previous) => {
      const old = previous[key];
      if (old && old !== img) disposeImage(old);
      const next = { ...previous, [key]: img };
      imagesRef.current = next;
      return next;
    });
  }, []);

  const clearImages = useCallback(() => {
    for (const img of Object.values(imagesRef.current)) disposeImage(img);
    imagesRef.current = {};
    loadedUrls.current.clear();
    setImages({});
  }, []);

  const setLiveAssets = useCallback(
    (assets: Record<string, string>) => {
      for (const [id, url] of Object.entries(assets)) {
        if (liveAssetUrls.current.get(id) === url) continue;

        liveAssetUrls.current.set(id, url);
        loadDataUrlImage(url, id)
          .then((img) => {
            if (liveAssetUrls.current.get(id) === url) putImage(id, img);
            else disposeImage(img);
          })
          .catch(() => {
            if (liveAssetUrls.current.get(id) === url) liveAssetUrls.current.delete(id);
          });
      }
    },
    [putImage],
  );

  useLiveWidget(hash, setWidget, setLiveAssets);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    let loadSeq = 0;

    const onHashChange = () => {
      loadSeq++;
      setHash(location.hash);
      liveAssetUrls.current.clear();
      clearImages();
      setWidget(null);
    };

    const onMessage = (e: MessageEvent) => {
      if (window.parent !== window && e.source !== window.parent) return;

      const msg = e.data as {
        type?: string;
        payload?: { widget?: unknown; images?: Record<string, string> };
      } | null;
      if (msg?.type !== "tinsl:load" || !isWidgetConfig(msg.payload?.widget)) return;

      const seq = ++loadSeq;
      setWidget(msg.payload.widget);
      const embedded = msg.payload.images ?? {};
      for (const [id, dataUrl] of Object.entries(embedded)) {
        loadDataUrlImage(dataUrl, id)
          .then((img) => {
            if (seq === loadSeq) putImage(id, img);
            else disposeImage(img);
          })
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
      loadSeq++;
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("message", onMessage);
      clearImages();
    };
  }, [clearImages, putImage]);

  useEffect(() => {
    if (!widget) return;
    const urls = collectWidgetUrls(widget);
    if (!urls.length) return;

    let cancelled = false;
    for (const url of urls) {
      if (loadedUrls.current.has(url)) continue;
      loadedUrls.current.add(url);

      loadExternalImage(url, () => {
        if (!cancelled) setImages((prev) => ({ ...prev }));
      })
        .then((img) => {
          if (!cancelled) putImage(url, img);
          else disposeImage(img);
        })
        .catch(() => {
          loadedUrls.current.delete(url);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [widget, putImage]);

  if (!widget) return null;

  return <WidgetCanvas widget={widget} images={images} />;
}
