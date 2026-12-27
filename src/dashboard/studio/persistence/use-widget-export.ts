import { useEffect, useMemo, useRef, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { collectWidgetUrls, localAssetIds } from "../../../shared/widget/codec.js";
import type { FramePads, WidgetConfig } from "../../../shared/widget/schema.js";
import { buildDirectWidgetUrl } from "../../../shared/widget/url-codec.js";
import { sanitizeForExport } from "../../widget-snapshot.js";

export function downloadLabel(busy: boolean, error: boolean, compact = false) {
  if (busy) return "Preparing…";
  if (error) return compact ? "Retry HTML" : "Try again";
  return compact ? "HTML" : "Download HTML";
}

function useDirectUrl(
  config: WidgetConfig,
  pads: FramePads,
  size: Video,
  key: string,
  hasLocalImages: boolean,
  debounceMs: number,
) {
  const [encoded, setEncoded] = useState<{
    config: WidgetConfig;
    key: string;
    url: string | null;
  }>();
  const hasEncoded = useRef(false);

  useEffect(() => {
    const record = (url: string | null) => {
      hasEncoded.current = true;
      setEncoded({ config, key, url });
    };

    if (!config.layers.length || hasLocalImages) return record(null);

    let active = true;
    const run = () => {
      const directConfig: WidgetConfig = {
        ...sanitizeForExport(config, pads),
        referenceSize: { w: size.width, h: size.height },
      };
      void buildDirectWidgetUrl(directConfig)
        .then((url) => active && record(url))
        .catch(() => active && record(null));
    };

    const delay = hasEncoded.current ? debounceMs : 0;
    if (!delay) {
      run();
      return () => {
        active = false;
      };
    }

    const id = window.setTimeout(run, delay);
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [config, pads, size.width, size.height, key, hasLocalImages, debounceMs]);

  const ready = encoded?.config === config && encoded.key === key;
  return { directUrl: ready ? encoded.url : null, pending: !ready };
}

export function useWidgetExport({
  config,
  pads,
  size,
  debounceMs = 0,
}: {
  config: WidgetConfig;
  pads: FramePads;
  size: Video;
  debounceMs?: number;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ config: WidgetConfig; key: string } | null>(null);

  const key = `${pads.join(",")}:${size.width}x${size.height}`;
  const hasLocalImages = useMemo(() => localAssetIds(config).length > 0, [config]);
  const hasLinkedImages = useMemo(() => collectWidgetUrls(config).length > 0, [config]);

  const { directUrl, pending } = useDirectUrl(config, pads, size, key, hasLocalImages, debounceMs);
  const canUseUrl = Boolean(directUrl || (pending && !hasLocalImages));
  const error = failed?.config === config && failed.key === key;

  async function download(filename: string): Promise<boolean> {
    if (!config.layers.length || busy) return false;
    setBusy(true);
    setFailed(null);

    try {
      const { downloadWidgetHtml } = await import("../../export-html.js");
      await downloadWidgetHtml(config, pads, filename, size);
      return true;
    } catch {
      setFailed({ config, key });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    directUrl,
    canUseUrl,
    hasLocalImages,
    hasLinkedImages,
    busy,
    error,
    clearError: () => setFailed(null),
    download,
  };
}
