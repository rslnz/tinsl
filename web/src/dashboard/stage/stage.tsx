import type { DecorTrack, FramePads, StageSize, WidgetConfig } from "@tinsl/shared";
import { useEffect, useRef, useState } from "react";
import { type ImageMap, WidgetCanvas } from "../../renderer/index.js";
import { HandlesOverlay } from "./handles-overlay.js";
import styles from "./stage.module.css";
import { StageEmpty } from "./stage-empty.js";
import { StageToolbar } from "./stage-toolbar.js";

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

const VIEWPORT_PADDING = 40;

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
  const [avail, setAvail] = useState({ w: 800, h: 520 });

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setAvail({
        w: Math.max(120, rect.width - VIEWPORT_PADDING),
        h: Math.max(120, rect.height - VIEWPORT_PADDING),
      });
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
  const renderWidget: WidgetConfig = widget.type === "decor" ? { ...widget, pads } : widget;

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

          {widget.type === "decor" && widget.tracks.length === 0 ? (
            <StageEmpty onAddTrack={onAddTrack} />
          ) : null}
        </div>
      </div>

      <StageToolbar
        size={size}
        zoomPct={Math.round(scale * 100)}
        paused={paused}
        cleanPreview={cleanPreview}
        bgMode={bgMode}
        bgImageUrl={bgImageUrl}
        onChangeSize={onChangeSize}
        onTogglePaused={onTogglePaused}
        onToggleClean={onToggleClean}
        onChangeBgMode={onChangeBgMode}
        onUploadBgImage={onUploadBgImage}
      />
    </div>
  );
}
