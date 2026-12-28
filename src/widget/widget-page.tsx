import { useCallback, useEffect, useRef, useState } from "react";
import { useWidgetImages } from "../renderer/images/use-widget-images.js";
import { WidgetCanvas } from "../renderer/index.js";
import { isRecord, readWidgetConfig, validImages, type WidgetConfig } from "../shared/index.js";
import { decodeWidgetHash } from "../shared/widget/url-codec.js";
import { useLiveWidget } from "./use-live-widget.js";

export function WidgetPage() {
  const [widget, setWidget] = useState<WidgetConfig | null>(null);
  const [hash, setHash] = useState(() => location.hash);
  const { images, sync } = useWidgetImages();
  const loadGen = useRef(0);

  const apply = useCallback(
    (next: WidgetConfig, embedded?: Record<string, string>) => {
      loadGen.current += 1;
      sync(next, embedded);
      setWidget(next);
    },
    [sync],
  );

  useLiveWidget(hash, apply);

  useEffect(() => {
    const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
    if (params.get("live")) return;

    let active = true;
    const gen = loadGen.current;
    void decodeWidgetHash(hash).then((decoded) => {
      if (active && loadGen.current === gen && location.hash === hash && decoded) apply(decoded);
    });

    return () => {
      active = false;
    };
  }, [hash, apply]);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";

    const onHashChange = () => {
      loadGen.current += 1;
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
        !validImages(msg.payload.images)
      )
        return;

      const next = readWidgetConfig(msg.payload.widget);
      if (next) apply(next, msg.payload.images);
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
