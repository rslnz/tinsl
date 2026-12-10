import {
  type EditorAppState,
  encodeWidgetUrl,
  type FramePads,
  localAssetIds,
  type WidgetConfig,
} from "@tinsl/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useObsWidget } from "./obs/use-obs-widget.js";

export function useDashboardExport(
  app: EditorAppState,
  activeWidget: WidgetConfig,
  pads: FramePads,
) {
  const [copied, setCopied] = useState(false);
  const [urlModalOpen, setUrlModalOpen] = useState(false);
  const [obsOpen, setObsOpen] = useState(false);

  const obs = useObsWidget(app);

  useEffect(() => {
    if (obs.passwordRejected) setObsOpen(true);
  }, [obs.passwordRejected]);

  const encodedParam = useMemo(() => encodeWidgetUrl(activeWidget, pads), [activeWidget, pads]);
  const obsUrl = `${window.location.origin}/w#w=${encodedParam}`;
  const hasLocalAssets = useMemo(() => localAssetIds(activeWidget).length > 0, [activeWidget]);

  const handleCopyUrl = useCallback(() => {
    if (!navigator.clipboard?.writeText) {
      setUrlModalOpen(true);
      return;
    }

    navigator.clipboard
      .writeText(obsUrl)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => setUrlModalOpen(true));
  }, [obsUrl]);

  return {
    obs,
    obsOpen,
    setObsOpen,
    obsUrl,
    hasLocalAssets,
    copied,
    urlModalOpen,
    setUrlModalOpen,
    handleCopyUrl,
  };
}
