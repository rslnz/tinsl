import {
  collectWidgetUrls,
  decodeWidgetParam,
  isWidgetConfig,
  type WidgetConfig,
} from "@tinsl/shared";
import { useEffect, useState } from "react";
import {
  type ImageMap,
  type LoadedImage,
  loadExternalImage,
  WidgetCanvas,
} from "../renderer/index.js";

function parseCurrentWidget(): WidgetConfig | null {
  return decodeWidgetParam(window.location.hash, window.location.search);
}

function loadDataUrlImage(id: string, dataUrl: string): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const img = new Image() as LoadedImage;
    img._id = id;
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export function WidgetPage() {
  const [widget, setWidget] = useState<WidgetConfig | null>(() => parseCurrentWidget());
  const [images, setImages] = useState<ImageMap>({});

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    const onHashChange = () => setWidget(parseCurrentWidget());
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
