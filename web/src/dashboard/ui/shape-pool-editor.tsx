import { type ColorOrderMode, isUrlRef } from "@tinsl/shared";
import { useRef, useState } from "react";
import { AddImageUrlModal } from "./add-image-url-modal.js";
import { BulbShapeIcon } from "./bulb-shape-icon.js";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import iconButtonStyles from "./icon-button.module.css";
import { ICON_SIZE, IconLink, IconPlus, IconUpload } from "./icons.js";
import { OrderToggle } from "./order-toggle.js";
import { Popover } from "./popover.js";
import styles from "./shape-pool-editor.module.css";
import { type PoolDropPos, ShapePoolRow } from "./shape-pool-row.js";

export interface ShapeOption {
  id: string;
  label: string;
}

export interface ShapePoolEditorProps {
  kind: "bulb" | "flake";
  options: readonly ShapeOption[];
  selectedShapes: readonly string[];
  assets: readonly string[];
  poolOrder?: readonly string[];
  shapeMode?: ColorOrderMode;
  assetPreviews?: Record<string, string>;
  onChangeShapes: (shapes: string[], poolOrder: string[]) => void;
  onUploadFiles?: (files: FileList) => void;
  onAddUrl?: (url: string) => void;
  onRemoveAsset?: (id: string) => void;
  onReorderPool?: (poolOrder: string[]) => void;
  onChangeMode?: (mode: ColorOrderMode) => void;
}

function resolveOrderedTokens(
  shapes: readonly string[],
  assets: readonly string[],
  poolOrder?: readonly string[],
): string[] {
  const valid = [...shapes.map((s) => `s:${s}`), ...assets.map((a) => `a:${a}`)];
  const validSet = new Set(valid);
  const out: string[] = [];
  if (Array.isArray(poolOrder)) {
    for (const tok of poolOrder) {
      if (validSet.has(tok) && !out.includes(tok)) out.push(tok);
    }
  }

  for (const tok of valid) {
    if (!out.includes(tok)) out.push(tok);
  }

  return out;
}

function assetLabel(id: string, assets: readonly string[]): string {
  if (isUrlRef(id)) {
    const seg = id.split("?")[0]?.split("/").filter(Boolean) ?? [];
    return seg[seg.length - 1] || "Image";
  }

  return `Image ${assets.indexOf(id) + 1}`;
}

export function ShapePoolEditor({
  kind,
  options,
  selectedShapes,
  assets,
  poolOrder,
  shapeMode = "seq",
  assetPreviews,
  onChangeShapes,
  onUploadFiles,
  onAddUrl,
  onRemoveAsset,
  onReorderPool,
  onChangeMode,
}: ShapePoolEditorProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [dragTok, setDragTok] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ tok: string; pos: PoolDropPos } | null>(null);

  const tokens = resolveOrderedTokens(selectedShapes, assets, poolOrder);
  const labelMap = new Map(options.map((o) => [o.id, o.label]));

  const toggleShape = (id: string) => {
    const exists = selectedShapes.includes(id);
    if (exists && tokens.length <= 1) return;
    const nextShapes = exists ? selectedShapes.filter((s) => s !== id) : [...selectedShapes, id];
    onChangeShapes(nextShapes, resolveOrderedTokens(nextShapes, assets, poolOrder));
  };

  const clearDrag = () => {
    setDragTok(null);
    setDropHint(null);
  };

  const handleDropOn = (targetTok: string) => {
    if (!dragTok || dragTok === targetTok || !onReorderPool) {
      clearDrag();
      return;
    }

    const fromIdx = tokens.indexOf(dragTok);
    const toIdx = tokens.indexOf(targetTok);
    if (fromIdx < 0 || toIdx < 0) {
      clearDrag();
      return;
    }

    const next = [...tokens];
    next.splice(fromIdx, 1);
    next.splice(toIdx, 0, dragTok);
    onReorderPool(next);
    clearDrag();
  };

  return (
    <div className={styles.wrap}>
      {onUploadFiles ? (
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onUploadFiles(e.target.files);
            e.target.value = "";
          }}
        />
      ) : null}

      <div className={styles.headRow}>
        <span className={styles.headLabel}>Shapes &amp; images</span>
        <div className={styles.headActions}>
          {onChangeMode && tokens.length > 1 ? (
            <OrderToggle value={shapeMode} label="Shape order" onChange={onChangeMode} />
          ) : null}
          <Popover
            trigger={<IconPlus size={ICON_SIZE.sm} />}
            triggerClassName={iconButtonStyles.btn}
            triggerLabel="Add shape or image"
          >
            {(close) => (
              <>
                <div className={styles.pickerGrid}>
                  {options.map((opt) => {
                    const active = selectedShapes.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={active ? `${opt.label} (remove)` : opt.label}
                        aria-label={opt.label}
                        aria-pressed={active}
                        className={`${styles.shapeBtn} ${active ? styles.shapeBtnActive : ""}`}
                        onClick={() => toggleShape(opt.id)}
                      >
                        {kind === "bulb" ? (
                          <BulbShapeIcon shape={opt.id} size={ICON_SIZE.md} />
                        ) : (
                          <FlakeShapeIcon shape={opt.id} size={ICON_SIZE.md} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {onUploadFiles || onAddUrl ? (
                  <div className={styles.pickerActions}>
                    {onUploadFiles ? (
                      <button
                        type="button"
                        className={styles.pickerActionBtn}
                        onClick={() => {
                          close();
                          fileRef.current?.click();
                        }}
                      >
                        <IconUpload size={ICON_SIZE.sm} />
                        <span>File</span>
                      </button>
                    ) : null}
                    {onAddUrl ? (
                      <button
                        type="button"
                        className={styles.pickerActionBtn}
                        onClick={() => {
                          close();
                          setUrlOpen(true);
                        }}
                      >
                        <IconLink size={ICON_SIZE.sm} />
                        <span>URL</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </Popover>
        </div>
      </div>

      <ul
        className={styles.poolList}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropHint(null);
        }}
      >
        {tokens.map((tok) => {
          const isAsset = tok.startsWith("a:");
          const id = tok.slice(2);
          return (
            <ShapePoolRow
              key={tok}
              kind={kind}
              token={tok}
              name={isAsset ? assetLabel(id, assets) : (labelMap.get(id) ?? id)}
              previewUrl={isAsset ? (assetPreviews?.[id] ?? id) : null}
              draggable={Boolean(onReorderPool && tokens.length > 1 && shapeMode === "seq")}
              isDragging={dragTok === tok}
              dropPos={dropHint?.tok === tok ? dropHint.pos : null}
              canRemove={tokens.length > 1}
              onDragStart={() => setDragTok(tok)}
              onDragOver={() => {
                if (!dragTok || dragTok === tok) {
                  setDropHint(null);
                  return;
                }

                const fromIdx = tokens.indexOf(dragTok);
                const toIdx = tokens.indexOf(tok);
                setDropHint({ tok, pos: fromIdx < toIdx ? "after" : "before" });
              }}
              onDragEnd={clearDrag}
              onDrop={() => handleDropOn(tok)}
              onRemove={() => {
                if (isAsset) onRemoveAsset?.(id);
                else toggleShape(id);
              }}
            />
          );
        })}
      </ul>

      {urlOpen && onAddUrl ? (
        <AddImageUrlModal onAdd={onAddUrl} onClose={() => setUrlOpen(false)} />
      ) : null}
    </div>
  );
}
