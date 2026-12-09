import type { DecorTrack, FramePads, StageSize, WidgetConfig } from "@tinsl/shared";
import { useEffect, useRef, useState } from "react";
import { type ImageMap, WidgetCanvas } from "../../renderer/index.js";
import { HandlesOverlay, type TrackPatchEntry } from "./handles-overlay.js";
import styles from "./stage.module.css";
import { StageEmpty } from "./stage-empty.js";
import type { SelectedVertex } from "./stage-geometry.js";
import { StageToolbar } from "./stage-toolbar.js";

export type StageBgMode = "grid" | "dark" | "image";

export interface StageProps {
  widget: WidgetConfig;
  size: StageSize;
  pads: FramePads;
  allowOverflow: boolean;
  images: ImageMap;
  selectedTrackIds: readonly string[];
  selectedVertex: SelectedVertex | null;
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
  onSelectTrack: (trackId: string, multi?: boolean) => void;
  onSelectTracks: (trackIds: readonly string[], additive?: boolean) => void;
  onSelectVertex: (vertex: SelectedVertex | null) => void;
  onClearSelection: () => void;
  onUpdateTrack: (trackId: string, patch: Partial<DecorTrack>, record?: boolean) => void;
  onBatchUpdateTracks: (updates: readonly TrackPatchEntry[], record?: boolean) => void;
}

const VIEWPORT_PADDING_X = 32;
const VIEWPORT_PADDING_Y = 76;
const PAD_BUDGET = 60;

function hasAnyPad(pads: FramePads): boolean {
  return pads[0] > 0 || pads[1] > 0 || pads[2] > 0 || pads[3] > 0;
}

function computeStageLayout(
  widget: WidgetConfig,
  size: StageSize,
  pads: FramePads,
  allowOverflow: boolean,
  avail: { w: number; h: number },
  frozenScale: number | null,
) {
  const effectivePads: FramePads = widget.type === "decor" ? pads : ([0, 0, 0, 0] as FramePads);
  const [pt, pr, pb, pl] = effectivePads;
  const fullW = size.w + pl + pr;
  const fullH = size.h + pt + pb;
  // Reserve a steady pad budget when overflow expansion is enabled so the inner frame stays still
  // while the outer dashed OBS bounds expand in real time
  const reservePad = widget.type === "decor" && allowOverflow ? PAD_BUDGET * 2 : 0;
  const budgetW = Math.max(fullW, size.w + reservePad);
  const budgetH = Math.max(fullH, size.h + reservePad);
  const liveScale = Math.min(1, avail.w / budgetW, avail.h / budgetH);
  const scale = frozenScale ?? liveScale;
  return {
    effectivePads,
    pt,
    pl,
    fullW,
    fullH,
    liveScale,
    scale,
    frameW: Math.max(40, Math.round(size.w * scale)),
    frameH: Math.max(40, Math.round(size.h * scale)),
  };
}

export function Stage({
  widget,
  size,
  pads,
  allowOverflow,
  images,
  selectedTrackIds,
  selectedVertex,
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
  onSelectTracks,
  onSelectVertex,
  onClearSelection,
  onUpdateTrack,
  onBatchUpdateTracks,
}: StageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [avail, setAvail] = useState({ w: 800, h: 520 });
  const [frozenScale, setFrozenScale] = useState<number | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setAvail({
        w: Math.max(180, rect.width - VIEWPORT_PADDING_X),
        h: Math.max(180, rect.height - VIEWPORT_PADDING_Y),
      });
    };
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    measure();
    return () => obs.disconnect();
  }, []);

  const { effectivePads, pt, pl, fullW, fullH, liveScale, scale, frameW, frameH } =
    computeStageLayout(widget, size, pads, allowOverflow, avail, frozenScale);
  const renderWidget: WidgetConfig =
    widget.type === "decor" ? { ...widget, pads: effectivePads } : widget;

  const showObsBounds = !cleanPreview && hasAnyPad(effectivePads);
  const showAreaLabel =
    !cleanPreview &&
    widget.type === "decor" &&
    widget.tracks.length > 0 &&
    !(bgMode === "image" && bgImageUrl);

  return (
    <div className={styles.stage}>
      <div
        ref={viewportRef}
        className={styles.viewport}
        onPointerDown={(e) => {
          if (e.target !== viewportRef.current) return;
          if (selectedVertex) onSelectVertex(null);
          else if (selectedTrackIds.length > 0) onClearSelection();
        }}
      >
        <div
          className={`${styles.obsFrame} ${bgMode === "dark" ? styles.bgDark : styles.bgGrid}`}
          style={{ width: frameW, height: frameH }}
        >
          {bgMode === "image" && bgImageUrl ? (
            <img src={bgImageUrl} alt="" className={styles.bgImage} />
          ) : null}

          {showAreaLabel ? (
            <span className={styles.areaLabel}>
              Your area: {size.w} × {size.h}
            </span>
          ) : null}

          <div
            className={`${styles.canvasWrap} ${showObsBounds ? styles.obsBounds : ""}`}
            style={{
              left: -Math.round(pl * scale),
              top: -Math.round(pt * scale),
              width: Math.round(fullW * scale),
              height: Math.round(fullH * scale),
            }}
          >
            {showObsBounds ? (
              <span className={styles.obsBoundsLabel}>
                OBS · {fullW} × {fullH}
              </span>
            ) : null}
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
              selectedVertex={selectedVertex}
              frameW={frameW}
              frameH={frameH}
              onSelectTrack={onSelectTrack}
              onSelectTracks={onSelectTracks}
              onSelectVertex={onSelectVertex}
              onClearSelection={onClearSelection}
              onUpdateTrack={onUpdateTrack}
              onBatchUpdateTracks={onBatchUpdateTracks}
              onDragStateChange={(dragging) => setFrozenScale(dragging ? liveScale : null)}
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
