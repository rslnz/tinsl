import { collectWidgetUrls, decodeWidgetParam, type WidgetConfig } from "@tinsl/shared";
import { useEffect, useState } from "react";
import { type ImageMap, loadExternalImage, WidgetCanvas } from "../renderer/index.js";

function parseCurrentWidget(): WidgetConfig | null {
  return decodeWidgetParam(window.location.hash, window.location.search);
}

export function WidgetPage() {
  const [widget, setWidget] = useState<WidgetConfig | null>(() => parseCurrentWidget());
  const [images, setImages] = useState<ImageMap>({});

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    const onHashChange = () => setWidget(parseCurrentWidget());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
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
