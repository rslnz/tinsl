import type { DecorTrack, FramePads, StageSize, WidgetConfig } from "@tinsl/shared";
import { useEffect, useRef, useState } from "react";
import { type ImageMap, WidgetCanvas } from "../../renderer/index.js";
import { IconButton } from "../ui/controls.js";
import {
  IconCircle,
  IconClean,
  IconFrame,
  IconGrid,
  IconImage,
  IconLine,
  IconMoon,
  IconPause,
  IconPlay,
} from "../ui/icons.js";
import { HandlesOverlay } from "./handles-overlay.js";
import styles from "./stage.module.css";

export type StageBgMode = "grid" | "dark" | "image";

export interface StageProps {
  widget: WidgetConfig;
  size: StageSize;
  pads: FramePads;
  images: ImageMap;
  selectedTrackIds: readonly string[];
  paused: boolean;
  cleanPreview: boolean;
  bgMode: StageBgMode;
  bgImageUrl: string | null;
  onChangeSize: (size: StageSize) => void;
  onTogglePaused: () => void;
  onToggleClean: () => void;
  onChangeBgMode: (mode: StageBgMode) => void;
  onUploadBgImage: (file: File) => void;
  onAddTrack: (preset: "line" | "frame" | "circle") => void;
  onSelectTrack: (trackId: string) => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
}

const MIN_DIM = 120;
const MAX_DIM = 3840;

function clampDim(raw: string, fallback: number): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIN_DIM, Math.min(MAX_DIM, n));
}

export function Stage({
  widget,
  size,
  pads,
  images,
  selectedTrackIds,
  paused,
  cleanPreview,
  bgMode,
  bgImageUrl,
  onChangeSize,
  onTogglePaused,
  onToggleClean,
  onChangeBgMode,
  onUploadBgImage,
  onAddTrack,
  onSelectTrack,
  onUpdateTrack,
}: StageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const bgFileRef = useRef<HTMLInputElement | null>(null);
  const [avail, setAvail] = useState({ w: 800, h: 520 });
  const [wDraft, setWDraft] = useState(String(size.w));
  const [hDraft, setHDraft] = useState(String(size.h));

  useEffect(() => {
    setWDraft(String(size.w));
    setHDraft(String(size.h));
  }, [size.w, size.h]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setAvail({ w: Math.max(120, rect.width - 40), h: Math.max(120, rect.height - 40) });
    };
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    measure();
    return () => obs.disconnect();
  }, []);

  const [pt, pr, pb, pl] = widget.type === "decor" ? pads : [0, 0, 0, 0];
  const fullW = size.w + pl + pr;
  const fullH = size.h + pt + pb;
  const scale = Math.min(1, avail.w / fullW, avail.h / fullH);
  const frameW = Math.max(40, Math.round(size.w * scale));
  const frameH = Math.max(40, Math.round(size.h * scale));
  const zoomPct = Math.round(scale * 100);

  const renderWidget: WidgetConfig = widget.type === "decor" ? { ...widget, pads } : widget;

  const isEmptyDecor = widget.type === "decor" && widget.tracks.length === 0;

  return (
    <div className={styles.stage}>
      <div ref={viewportRef} className={styles.viewport}>
        <div
          className={`${styles.obsFrame} ${bgMode === "dark" ? styles.bgDark : styles.bgGrid}`}
          style={{ width: frameW, height: frameH }}
        >
          {bgMode === "image" && bgImageUrl ? (
            <img src={bgImageUrl} alt="" className={styles.bgImage} />
          ) : null}

          <div
            className={styles.canvasWrap}
            style={{
              left: -Math.round(pl * scale),
              top: -Math.round(pt * scale),
              width: Math.round(fullW * scale),
              height: Math.round(fullH * scale),
            }}
          >
            <WidgetCanvas
              widget={renderWidget}
              images={images}
              paused={paused}
              width={fullW}
              height={fullH}
            />
          </div>

          {!cleanPreview && widget.type === "decor" && widget.tracks.length > 0 ? (
            <HandlesOverlay
              tracks={widget.tracks}
              selectedTrackIds={selectedTrackIds}
              frameW={frameW}
              frameH={frameH}
              onSelectTrack={onSelectTrack}
              onUpdateTrack={onUpdateTrack}
            />
          ) : null}

          {isEmptyDecor ? (
            <div className={styles.emptyOverlay}>
              <span className={styles.emptyTitle}>Add an element to start decorating</span>
              <div className={styles.emptyBtns}>
                <button
                  type="button"
                  className={styles.emptyBtn}
                  onClick={() => onAddTrack("line")}
                >
                  <IconLine size={15} />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  className={styles.emptyBtn}
                  onClick={() => onAddTrack("frame")}
                >
                  <IconFrame size={15} />
                  <span>Frame</span>
                </button>
                <button
                  type="button"
                  className={styles.emptyBtn}
                  onClick={() => onAddTrack("circle")}
                >
                  <IconCircle size={15} />
                  <span>Circle</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.toolGroup}>
          <input
            type="text"
            inputMode="numeric"
            className={styles.dimInput}
            aria-label="Width"
            value={wDraft}
            onChange={(e) => setWDraft(e.target.value)}
            onBlur={() => onChangeSize({ w: clampDim(wDraft, size.w), h: size.h })}
            onKeyDown={(e) => {
              if (e.key === "Enter") onChangeSize({ w: clampDim(wDraft, size.w), h: size.h });
            }}
          />
          <span className={styles.dimSep}>×</span>
          <input
            type="text"
            inputMode="numeric"
            className={styles.dimInput}
            aria-label="Height"
            value={hDraft}
            onChange={(e) => setHDraft(e.target.value)}
            onBlur={() => onChangeSize({ w: size.w, h: clampDim(hDraft, size.h) })}
            onKeyDown={(e) => {
              if (e.key === "Enter") onChangeSize({ w: size.w, h: clampDim(hDraft, size.h) });
            }}
          />
          <span className={styles.zoomBadge}>{zoomPct}%</span>
        </div>

        <div className={styles.toolGroup}>
          <input
            ref={bgFileRef}
            type="file"
            accept="image/*"
            className={styles.hiddenInput}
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
            <IconGrid size={15} />
          </IconButton>
          <IconButton
            title="Dark background"
            active={bgMode === "dark"}
            onClick={() => onChangeBgMode("dark")}
          >
            <IconMoon size={15} />
          </IconButton>
          <IconButton
            title="OBS screenshot background"
            active={bgMode === "image"}
            onClick={() => {
              if (bgImageUrl && bgMode !== "image") onChangeBgMode("image");
              else bgFileRef.current?.click();
            }}
          >
            <IconImage size={15} />
          </IconButton>
        </div>

        <div className={styles.toolGroup}>
          <IconButton title={paused ? "Play (Space)" : "Pause (Space)"} onClick={onTogglePaused}>
            {paused ? <IconPlay size={15} /> : <IconPause size={15} />}
          </IconButton>
          <IconButton
            title="Clean preview (hide handles)"
            active={cleanPreview}
            onClick={onToggleClean}
          >
            <IconClean size={15} />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
