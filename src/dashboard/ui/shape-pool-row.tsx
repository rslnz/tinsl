import { useEffect, useState } from "react";
import { emojiGlyph, isUrlRef } from "../../shared/index.js";
import { getAssetBlob } from "../state/asset-store.js";
import { BULB_SHAPE_OPTIONS, FLAKE_SHAPE_OPTIONS } from "../state/presets.js";
import { BulbShapeIcon } from "./bulb-shape-icon.js";
import { Button } from "./button.js";
import palette from "./color-editor.module.css";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import { ICON_SIZE } from "./icons.js";
import type { PopoverProps } from "./popover.js";
import { Popover } from "./popover.js";
import styles from "./shape-pool-editor.module.css";
import { PoolSlot } from "./sortable-pool.js";

const BULB_IDS = new Set(BULB_SHAPE_OPTIONS.map((opt) => opt.id));
const FLAKE_IDS = new Set(FLAKE_SHAPE_OPTIONS.map((opt) => opt.id));

export function ShapeIcon({
  shape,
  kind,
  size = ICON_SIZE.md,
}: {
  shape: string;
  kind: "bulb" | "flake";
  size?: number;
}) {
  const glyph = emojiGlyph(shape);
  if (glyph) {
    return (
      <span className={styles.emojiIcon} style={{ fontSize: size }} aria-hidden="true">
        {glyph}
      </span>
    );
  }

  if (kind === "bulb") {
    return BULB_IDS.has(shape) ? (
      <BulbShapeIcon shape={shape} size={size} />
    ) : (
      <FlakeShapeIcon shape={shape} size={size} />
    );
  }

  return FLAKE_IDS.has(shape) ? (
    <FlakeShapeIcon shape={shape} size={size} />
  ) : (
    <BulbShapeIcon shape={shape} size={size} />
  );
}

interface ShapePoolRowProps {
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

    void getAssetBlob(id).then((blob) => {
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
    <PoolSlot enabled={draggable} index={index}>
      {arrow}

      <Popover
        screenKey={`image:${kind}:${index}`}
        title={name}
        trigger={(trigger) => (
          <Button
            {...trigger}
            iconOnly
            className={`${palette.shapeSwatch} ${draggable ? palette.swatchDraggable : ""}`}
            aria-label={name}
            title={name}
          >
            {isAsset && previewUrl ? (
              <img
                draggable={false}
                src={previewUrl}
                alt=""
                className={styles.poolThumb}
                width={18}
                height={18}
              />
            ) : (
              <ShapeIcon shape={id} kind={kind} size={ICON_SIZE.sm} />
            )}
          </Button>
        )}
      >
        {children}
      </Popover>
    </PoolSlot>
  );
}
