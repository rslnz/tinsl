import type { StageSize } from "@tinsl/shared";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "../ui/icon-button.js";
import {
  ICON_SIZE,
  IconClean,
  IconGrid,
  IconHeight,
  IconImage,
  IconMoon,
  IconPause,
  IconPlay,
  IconWidth,
} from "../ui/icons.js";
import type { StageBgMode } from "./stage.js";
import styles from "./stage.module.css";

export interface StageToolbarProps {
  size: StageSize;
  zoomPct: number;
  paused: boolean;
  cleanPreview: boolean;
  bgMode: StageBgMode;
  bgImageUrl: string | null;
  onChangeSize: (size: StageSize) => void;
  onTogglePaused: () => void;
  onToggleClean: () => void;
  onChangeBgMode: (mode: StageBgMode) => void;
  onUploadBgImage: (file: File) => void;
}

const MIN_W = 100;
const MIN_H = 80;
const MAX_DIM = 3840;

function clampDim(raw: string, fallback: number, min: number): number {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.max(min, Math.min(MAX_DIM, n)) : fallback;
}

export function StageToolbar({
  size,
  zoomPct,
  paused,
  cleanPreview,
  bgMode,
  bgImageUrl,
  onChangeSize,
  onTogglePaused,
  onToggleClean,
  onChangeBgMode,
  onUploadBgImage,
}: StageToolbarProps) {
  const bgFileRef = useRef<HTMLInputElement | null>(null);
  const [wDraft, setWDraft] = useState(String(size.w));
  const [hDraft, setHDraft] = useState(String(size.h));

  useEffect(() => {
    setWDraft(String(size.w));
    setHDraft(String(size.h));
  }, [size.w, size.h]);

  const commitW = () => onChangeSize({ w: clampDim(wDraft, size.w, MIN_W), h: size.h });
  const commitH = () => onChangeSize({ w: size.w, h: clampDim(hDraft, size.h, MIN_H) });

  return (
    <div className={styles.toolbar}>
      <div className={styles.toolGroup}>
        <label className={styles.dimLabel} title="Width">
          <IconWidth size={ICON_SIZE.sm} />
          <input
            type="text"
            inputMode="numeric"
            className={styles.dimInput}
            aria-label="Width"
            value={wDraft}
            onChange={(e) => setWDraft(e.target.value)}
            onBlur={commitW}
            onKeyDown={(e) => {
              if (e.code === "Enter") commitW();
            }}
          />
        </label>
        <span className={styles.dimSep}>×</span>
        <label className={styles.dimLabel} title="Height">
          <IconHeight size={ICON_SIZE.sm} />
          <input
            type="text"
            inputMode="numeric"
            className={styles.dimInput}
            aria-label="Height"
            value={hDraft}
            onChange={(e) => setHDraft(e.target.value)}
            onBlur={commitH}
            onKeyDown={(e) => {
              if (e.code === "Enter") commitH();
            }}
          />
        </label>
        <span className={styles.zoomBadge}>{zoomPct}%</span>
      </div>

      <span className={styles.toolDivider} aria-hidden="true" />

      <div className={styles.toolGroup}>
        <input
          ref={bgFileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadBgImage(file);
            e.target.value = "";
          }}
        />
        <IconButton
          title="Transparency grid"
          active={bgMode === "grid"}
          onClick={() => onChangeBgMode("grid")}
        >
          <IconGrid size={ICON_SIZE.sm} />
        </IconButton>
        <IconButton
          title="Dark background"
          active={bgMode === "dark"}
          onClick={() => onChangeBgMode("dark")}
        >
          <IconMoon size={ICON_SIZE.sm} />
        </IconButton>
        <IconButton
          title="OBS screenshot background"
          active={bgMode === "image"}
          onClick={() => {
            if (bgImageUrl && bgMode !== "image") onChangeBgMode("image");
            else bgFileRef.current?.click();
          }}
        >
          <IconImage size={ICON_SIZE.sm} />
        </IconButton>
      </div>

      <span className={styles.toolDivider} aria-hidden="true" />

      <div className={styles.toolGroup}>
        <IconButton title={paused ? "Play (Space)" : "Pause (Space)"} onClick={onTogglePaused}>
          {paused ? <IconPlay size={ICON_SIZE.sm} /> : <IconPause size={ICON_SIZE.sm} />}
        </IconButton>
        <IconButton
          title="Clean preview (hide handles)"
          active={cleanPreview}
          onClick={onToggleClean}
        >
          <IconClean size={ICON_SIZE.sm} />
        </IconButton>
      </div>
    </div>
  );
}
