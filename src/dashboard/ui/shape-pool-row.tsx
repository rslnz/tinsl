import { useEffect, useState } from "react";
import { isUrlRef } from "../../shared/index.js";
import { projectImages } from "../state/image-library.js";
import { BulbShapeIcon } from "./bulb-shape-icon.js";
import palette from "./color-editor.module.css";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import { ICON_SIZE } from "./icons.js";
import type { PopoverProps } from "./popover.js";
import { Popover } from "./popover.js";
import styles from "./shape-pool-editor.module.css";

export interface ShapePoolRowProps {
  kind: "bulb" | "flake";
  token: string;
  name: string;
  draggable: boolean;
  index: number;
  arrow: React.ReactNode;
  children: PopoverProps["children"];
}

function usePreview(id?: string) {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!id || id.startsWith("data:image/") || isUrlRef(id)) return;

    let active = true;
    let preview: string | undefined;

    void projectImages.read(id).then((blob) => {
      if (!active || !blob) return;

      preview = URL.createObjectURL(blob);
      setUrl(preview);
    });

    return () => {
      active = false;
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [id]);

  return id?.startsWith("data:image/") || isUrlRef(id) ? id : url;
}

export function ShapePoolRow({
  kind,
  token,
  name,
  draggable,
  index,
  arrow,
  children,
}: ShapePoolRowProps) {
  const isAsset = token.startsWith("a:");
  const id = token.slice(2);
  const previewUrl = usePreview(isAsset ? id : undefined);

  return (
    <li data-move={draggable ? index : undefined} className={palette.swatchSlot}>
      {arrow}

      <Popover
        triggerIcon
        triggerClassName={`${palette.addSwatch} ${draggable ? palette.swatchDraggable : ""}`}
        triggerLabel={name}
        trigger={
          isAsset && previewUrl ? (
            <img
              draggable={false}
              src={previewUrl}
              alt=""
              className={styles.poolThumb}
              width={18}
              height={18}
            />
          ) : kind === "bulb" ? (
            <BulbShapeIcon shape={id} size={ICON_SIZE.sm} />
          ) : (
            <FlakeShapeIcon shape={id} size={ICON_SIZE.sm} />
          )
        }
      >
        {children}
      </Popover>
    </li>
  );
}
