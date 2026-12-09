import type { ColorOrderMode } from "@tinsl/shared";
import { useRef, useState } from "react";
import { BulbShapeIcon } from "./bulb-shape-icon.js";
import { FlakeShapeIcon } from "./flake-shape-icon.js";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconClose, IconLink, IconShuffle, IconUpload } from "./icons.js";
import styles from "./shape-pool-editor.module.css";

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
  poolOrder: readonly string[] | undefined,
): string[] {
  const valid = new Set<string>([...shapes.map((s) => `s:${s}`), ...assets.map((a) => `a:${a}`)]);
  const out: string[] = [];
  for (const tok of poolOrder ?? []) {
    if (valid.has(tok) && !out.includes(tok)) out.push(tok);
  }
  for (const s of shapes) {
    const tok = `s:${s}`;
    if (!out.includes(tok)) out.push(tok);
  }
  for (const a of assets) {
    const tok = `a:${a}`;
    if (!out.includes(tok)) out.push(tok);
  }
  return out;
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

  const tokens = resolveOrderedTokens(selectedShapes, assets, poolOrder);

  const toggleShape = (id: string) => {
    const has = selectedShapes.includes(id);
    if (has && selectedShapes.length <= 1 && assets.length === 0) return;
    const nextShapes = has ? selectedShapes.filter((s) => s !== id) : [...selectedShapes, id];
    const nextOrder = has ? tokens.filter((t) => t !== `s:${id}`) : [...tokens, `s:${id}`];
    onChangeShapes(nextShapes, nextOrder);
  };

  const handleDropOn = (targetTok: string) => {
    if (!dragTok || dragTok === targetTok || !onReorderPool) return;
    const next = tokens.filter((t) => t !== dragTok);
    const targetIdx = next.indexOf(targetTok);
    if (targetIdx < 0) return;
    next.splice(targetIdx, 0, dragTok);
    onReorderPool(next);
    setDragTok(null);
  };

  const submitUrl = () => {
    const clean = urlValue.trim();
    if (!clean || !/^https?:\/\//i.test(clean) || !onAddUrl) return;
    onAddUrl(clean);
    setUrlValue("");
    setUrlOpen(false);
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.grid}>
        {options.map((opt) => {
          const active = selectedShapes.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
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

      <div className={styles.actionsRow}>
        {onUploadFiles ? (
          <>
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
            <IconButton title="Upload image / GIF" onClick={() => fileRef.current?.click()}>
              <IconUpload size={ICON_SIZE.sm} />
            </IconButton>
          </>
        ) : null}

        {onAddUrl ? (
          <IconButton
            title="Add image URL"
            active={urlOpen}
            onClick={() => setUrlOpen((prev) => !prev)}
          >
            <IconLink size={ICON_SIZE.sm} />
          </IconButton>
        ) : null}

        {urlOpen ? (
          <input
            type="url"
            className={styles.urlInput}
            placeholder="https://…/image.png"
            value={urlValue}
            onChange={(e) => setUrlValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitUrl();
              if (e.key === "Escape") setUrlOpen(false);
            }}
          />
        ) : (
          <div style={{ flex: 1 }} />
        )}

        {onChangeMode ? (
          <IconButton
            title={shapeMode === "random" ? "Shuffle shapes: On" : "Shuffle shapes: Off"}
            active={shapeMode === "random"}
            onClick={() => onChangeMode(shapeMode === "random" ? "seq" : "random")}
          >
            <IconShuffle size={ICON_SIZE.sm} />
          </IconButton>
        ) : null}
      </div>

      {tokens.length > 1 || assets.length > 0 ? (
        <ul className={styles.poolList}>
          {tokens.map((tok) => {
            const isAsset = tok.startsWith("a:");
            const id = tok.slice(2);
            const previewUrl = isAsset ? (assetPreviews?.[id] ?? id) : null;
            const canRemove = tokens.length > 1;
            return (
              <li
                key={tok}
                draggable={Boolean(onReorderPool)}
                className={styles.poolChip}
                onDragStart={() => setDragTok(tok)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOn(tok)}
              >
                {isAsset && previewUrl ? (
                  <img src={previewUrl} alt="" className={styles.poolThumb} />
                ) : kind === "bulb" ? (
                  <BulbShapeIcon shape={id} size={ICON_SIZE.xs} />
                ) : (
                  <FlakeShapeIcon shape={id} size={ICON_SIZE.xs} />
                )}
                {canRemove ? (
                  <button
                    type="button"
                    className={styles.chipRemove}
                    aria-label={`Remove ${id}`}
                    onClick={() => {
                      if (isAsset) onRemoveAsset?.(id);
                      else toggleShape(id);
                    }}
                  >
                    <IconClose size={ICON_SIZE.xs} />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
