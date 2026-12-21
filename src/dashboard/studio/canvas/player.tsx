import { useEffect, useMemo } from "react";
import { useWidgetImages } from "../../../renderer/images/use-widget-images.js";
import { WidgetCanvas } from "../../../renderer/widget-canvas.js";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { WidgetConfig } from "../../../shared/index.js";
import { H, type Project, W } from "../../../shared/scene/scene.js";
import { visibleByLevel } from "../../../shared/scene/widget.js";
import { framedWidget, type StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { decodeBlobToImage } from "../../state/asset-store.js";
import { projectImages } from "../../state/image-library.js";
import s from "./stage.module.css";

async function loadFile(id: string) {
  const blob = await projectImages.read(id);
  if (!blob) throw Error("Missing image");

  const { image, previewUrl } = await decodeBlobToImage(blob, id);
  URL.revokeObjectURL(previewUrl);
  return image;
}

function Layer({ config }: { config: WidgetConfig }) {
  const { images, sync } = useWidgetImages(loadFile);
  useEffect(() => sync(config), [config, sync]);

  // Zooming a large widget must not allocate a full-resolution bitmap at every scale.
  return <WidgetCanvas widget={config} images={images} maxResolution={4096} />;
}

export function Layers({
  items,
  styles,
  frame,
  size,
}: Project & { frame?: StandaloneFrame; size?: Video }) {
  const layers = useMemo(
    () =>
      Array.from(visibleByLevel(items), ([level, batch]) => ({
        level,
        config: {
          ...framedWidget(batch, styles, frame, size),
          pads: frame?.pads,
          referenceSize: { w: frame?.width ?? W, h: frame?.height ?? H },
        },
      })),
    [items, styles, frame, size],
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
