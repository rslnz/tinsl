import { useCallback, useEffect, useState } from "react";
import { useWidgetImages } from "../renderer/images/use-widget-images.js";
import { WidgetCanvas } from "../renderer/index.js";
import { isRecord, isWidgetConfig, validImages, type WidgetConfig } from "../shared/index.js";
import { useLiveWidget } from "./use-live-widget.js";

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
      if (window.parent === window || e.source !== window.parent) return;
      const msg: unknown = e.data;
      if (
        !isRecord(msg) ||
        msg.type !== "tinsl:load" ||
        !isRecord(msg.payload) ||
        !isWidgetConfig(msg.payload.widget) ||
        !validImages(msg.payload.images)
      )
        return;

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
    };
  }, [apply, sync]);

  if (!widget) return null;

  return <WidgetCanvas widget={widget} images={images} />;
}
