import { useEffect, useMemo, useState } from "react";
import { type ImageMap, loadExternalImage } from "../../../renderer/index.js";
import { WidgetCanvas } from "../../../renderer/widget-canvas.js";
import {
  collectWidgetUrls,
  isUrlRef,
  localAssetIds,
  type WidgetConfig,
} from "../../../shared/index.js";
import { H, isEmptyShape, type Placement, type Project, W } from "../../../shared/scene/scene.js";
import { framedWidget, type StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { decodeBlobToImage } from "../../state/asset-store.js";
import { projectImages } from "../../state/image-library.js";
import s from "./stage.module.css";

export function groups(items: Placement[]): Map<number, Placement[]> {
  const out = new Map<number, Placement[]>();

  for (const item of items) {
    if (item.hidden || isEmptyShape(item)) continue;

    const list = out.get(item.level) ?? [];
    list.push(item);
    out.set(item.level, list);
  }

  return out;
}

async function loadImage(id: string, refresh: () => void) {
  if (id.startsWith("data:image/") || isUrlRef(id)) return loadExternalImage(id, refresh);

  const blob = await projectImages.read(id);
  if (!blob) throw Error("Missing image");

  const { image, previewUrl } = await decodeBlobToImage(blob, id);
  URL.revokeObjectURL(previewUrl);
  return image;
}

function Layer({ config }: { config: WidgetConfig }) {
  const [images, set] = useState<ImageMap>({});

  const ids = JSON.stringify([...collectWidgetUrls(config), ...localAssetIds(config)]);

  useEffect(() => {
    let active = true;
    const next: ImageMap = {};

    const refresh = () => {
      if (active) set({ ...next });
    };

    set((current) => (Object.keys(current).length ? {} : current));

    for (const id of JSON.parse(ids) as string[]) {
      loadImage(id, refresh)
        .then((img) => {
          next[id] = img;
          refresh();
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [ids]);

  // Zooming a large widget must not allocate a full-resolution bitmap at every scale.
  return <WidgetCanvas widget={config} images={images} maxResolution={4096} />;
}

export function Layers({ items, styles, frame }: Project & { frame?: StandaloneFrame }) {
  const layers = useMemo(
    () =>
      Array.from(groups(items), ([level, batch]) => ({
        level,
        config: {
          ...framedWidget(batch, styles, frame),
          pads: frame?.pads,
          referenceSize: { w: frame?.width ?? W, h: frame?.height ?? H },
        },
      })),
    [items, styles, frame],
  );

  return (
    <>
      {layers.map(({ level, config }) => (
        <div key={level} className={s.layer} style={{ zIndex: level }}>
          <Layer config={config} />
        </div>
      ))}
    </>
  );
}
