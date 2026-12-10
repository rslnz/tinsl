import { useCallback, useEffect, useState } from "react";
import { type ImageMap, loadExternalImage } from "../../renderer/index.js";
import {
  collectWidgetUrls,
  localAssetIds,
  shortId,
  type WidgetConfig,
} from "../../shared/index.js";
import { decodeBlobToImage, deleteAssetBlob, getAssetBlob, putAssetBlob } from "./asset-store.js";

const PREVIEW_BG_KEY = "__previewBg__";

export function useWidgetAssets(activeWidget: WidgetConfig) {
  const [images, setImages] = useState<ImageMap>({});
  const [assetPreviews, setAssetPreviews] = useState<Record<string, string>>({});
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;
    getAssetBlob(PREVIEW_BG_KEY).then((blob) => {
      if (!blob) return;
      activeUrl = URL.createObjectURL(blob);
      setBgImageUrl(activeUrl);
    });
    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    for (const url of collectWidgetUrls(activeWidget)) {
      if (images[url]) continue;
      loadExternalImage(url, () => {
        if (!cancelled) setImages((prev) => ({ ...prev }));
      })
        .then((img) => {
          if (cancelled) return;
          setImages((prev) => ({ ...prev, [url]: img }));
          setAssetPreviews((prev) => ({ ...prev, [url]: url }));
        })
        .catch(() => {
          // Ignore broken external URLs so the rest of the overlay keeps rendering
        });
    }

    for (const id of localAssetIds(activeWidget)) {
      if (images[id]) continue;
      getAssetBlob(id).then(async (blob) => {
        if (!blob || cancelled) return;
        const { image, previewUrl } = await decodeBlobToImage(blob, id);
        if (cancelled) {
          URL.revokeObjectURL(previewUrl);
          return;
        }

        setImages((prev) => ({ ...prev, [id]: image }));
        setAssetPreviews((prev) => ({ ...prev, [id]: previewUrl }));
      });
    }

    return () => {
      cancelled = true;
    };
  }, [activeWidget, images]);

  const uploadFiles = useCallback(async (files: FileList): Promise<string[]> => {
    const addedIds: string[] = [];
    for (const file of Array.from(files)) {
      const id = shortId("img");
      await putAssetBlob(id, file);
      const { image, previewUrl } = await decodeBlobToImage(file, id);
      setImages((prev) => ({ ...prev, [id]: image }));
      setAssetPreviews((prev) => ({ ...prev, [id]: previewUrl }));
      addedIds.push(id);
    }

    return addedIds;
  }, []);

  const uploadBgImage = useCallback(async (file: File): Promise<void> => {
    await putAssetBlob(PREVIEW_BG_KEY, file);
    const url = URL.createObjectURL(file);
    setBgImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  }, []);

  const clearBgImage = useCallback(async (): Promise<void> => {
    await deleteAssetBlob(PREVIEW_BG_KEY);
    setBgImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  return { images, assetPreviews, bgImageUrl, uploadFiles, uploadBgImage, clearBgImage };
}
