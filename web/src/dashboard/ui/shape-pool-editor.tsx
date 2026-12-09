import { type ColorOrderMode, isUrlRef } from "@tinsl/shared";
import { useRef, useState } from "react";
import { BulbShapeIcon } from "./bulb-shape-icon.js";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconClose, IconLink, IconPlus, IconUpload } from "./icons.js";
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
  const [urlValue, setUrlValue] = useState("");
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

  const handleDropOn = (targetTok: string, pos: PoolDropPos) => {
    if (!dragTok || dragTok === targetTok || !onReorderPool) {
      clearDrag();
      return;
    }
    const next = tokens.filter((t) => t !== dragTok);
    const to = next.indexOf(targetTok);
    if (to < 0) {
      clearDrag();
      return;
    }
    next.splice(pos === "after" ? to + 1 : to, 0, dragTok);
    onReorderPool(next);
    clearDrag();
  };

  const submitUrl = () => {
    const trimmed = urlValue.trim();
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) return;
    onAddUrl?.(trimmed);
    setUrlValue("");
    setUrlOpen(false);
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
            trigger={
              <IconButton title="Add shape or image">
                <IconPlus size={ICON_SIZE.sm} />
              </IconButton>
            }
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
                        <IconUpload size={ICON_SIZE.xs} />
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
                        <IconLink size={ICON_SIZE.xs} />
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

      {urlOpen ? (
        <div className={styles.urlRow}>
          <input
            type="url"
            className={styles.urlInput}
            placeholder="https://…/image.png"
            value={urlValue}
            onChange={(e) => setUrlValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.code === "Enter") submitUrl();
              if (e.code === "Escape") setUrlOpen(false);
            }}
          />
          <IconButton title="Add URL" onClick={submitUrl}>
            <IconPlus size={ICON_SIZE.xs} />
          </IconButton>
          <IconButton title="Cancel" onClick={() => setUrlOpen(false)}>
            <IconClose size={ICON_SIZE.xs} />
          </IconButton>
        </div>
      ) : null}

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
              onDragOver={(pos) => {
                if (dragTok && dragTok !== tok) setDropHint({ tok, pos });
              }}
              onDragEnd={clearDrag}
              onDrop={(pos) => handleDropOn(tok, pos)}
              onRemove={() => {
                if (isAsset) onRemoveAsset?.(id);
                else toggleShape(id);
              }}
            />
          );
        })}
      </ul>
    </div>
  );
}
