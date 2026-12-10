import { useCallback, useEffect, useState } from "react";
import type { WidgetConfig } from "../shared/index.js";
import type { StageBgMode } from "./stage/stage.js";
import { useWidgetAssets } from "./state/use-widget-assets.js";

export function useDashboardPreview(widget: WidgetConfig) {
  const [cleanPreview, setCleanPreview] = useState(false);
  const [bgMode, setBgMode] = useState<StageBgMode>("dark");

  const { images, assetPreviews, bgImageUrl, uploadFiles, uploadBgImage, clearBgImage } =
    useWidgetAssets(widget);

  useEffect(() => {
    if (bgImageUrl) setBgMode("image");
  }, [bgImageUrl]);

  const handleChangeBgMode = useCallback(
    (mode: StageBgMode) => {
      if (mode !== "image" && bgImageUrl) {
        void clearBgImage();
      }

      setBgMode(mode);
    },
    [bgImageUrl, clearBgImage],
  );

  return {
    images,
    assetPreviews,
    bgImageUrl,
    uploadFiles,
    uploadBgImage,
    cleanPreview,
    setCleanPreview,
    bgMode,
    setBgMode,
    handleChangeBgMode,
  };
}
