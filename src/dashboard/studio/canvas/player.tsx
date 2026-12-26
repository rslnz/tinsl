import { useEffect, useMemo } from "react";
import { useWidgetImages } from "../../../renderer/images/use-widget-images.js";
import { WidgetCanvas } from "../../../renderer/widget-canvas.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { WidgetConfig } from "../../../shared/index.js";
import { H, type Project, W } from "../../../shared/scene/scene.js";
import { visibleByLevel } from "../../../shared/scene/widget.js";
import { framedWidget, type StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { decodeBlobToImage, getAssetBlob } from "../../state/asset-store.js";
import s from "./stage.module.css";

async function loadFile(id: string) {
  const blob = await getAssetBlob(id);
  if (!blob) throw Error("Missing image");
  return decodeBlobToImage(blob);
}

function Layer({ config }: { config: WidgetConfig }) {
  const { images, sync } = useWidgetImages(loadFile);
  useEffect(() => sync(config), [config, sync]);

  // Keep the studio backing buffer fixed to the widget frame so zoom never reallocates or wipes caches.
  return <WidgetCanvas widget={config} images={images} maxResolution={2048} fixedResolution />;
}

function referenceFor(frame?: StandaloneFrame, size?: Video) {
  if (frame) return { w: frame.width, h: frame.height };
  if (size && size.width > 0 && size.height > 0) {
    const scale = Math.min(size.width / W, size.height / H);
    return { w: size.width / scale, h: size.height / scale };
  }

  return { w: W, h: H };
}

export function Layers({
  items,
  styles,
  frame,
  prepared,
  size,
}: Project & { frame?: StandaloneFrame; prepared?: WidgetConfig; size?: Video }) {
  const layers = useMemo(() => {
    const groups = visibleByLevel(items);
    const indexed =
      prepared && groups.size > 1
        ? new Map(prepared.layers.map((layer) => [layer.id, layer]))
        : null;
    const referenceSize = referenceFor(frame, size);
    return Array.from(groups, ([level, batch]) => {
      const config = prepared ?? framedWidget(batch, styles, frame, size);
      const layers = indexed ? batch.flatMap((item) => indexed.get(item.id) ?? []) : config.layers;
      return { level, config: { ...config, layers, pads: frame?.pads, referenceSize } };
    });
  }, [items, styles, frame, size, prepared]);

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
