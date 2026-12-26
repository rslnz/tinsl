import { type CSSProperties, useMemo } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import {
  type Placement,
  type Project,
  type Source,
  sourceKey,
} from "../../../shared/scene/scene.js";
import { clipsLayout, type WidgetLayout } from "../../../shared/widget/layout.js";
import type { CanvasWidget } from "../../../shared/widget/schema.js";
import type { StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconFocus } from "../../ui/icons.js";
import { useScenes } from "../scene-context.js";
import type { CanvasBg } from "./canvas-bg.js";
import { Layers } from "./player.js";
import { SceneLayer } from "./sources.js";
import bg from "./sources.module.css";
import s from "./stage.module.css";

export function innerBox(frame?: StandaloneFrame): CSSProperties | undefined {
  if (!frame) return;
  const [top, right, bottom, left] = frame.pads;

  if (frame.trim) {
    const { box, size } = frame.trim;
    return {
      left: `${(100 * (left - box[0])) / frame.width}%`,
      top: `${(100 * (top - box[1])) / frame.height}%`,
      width: `${(100 * size.width) / frame.width}%`,
      height: `${(100 * size.height) / frame.height}%`,
    };
  }

  return {
    top: `${(100 * top) / frame.height}%`,
    bottom: `${(100 * bottom) / frame.height}%`,
    left: `${(100 * left) / frame.width}%`,
    right: `${(100 * right) / frame.width}%`,
  };
}

function overflowClip(frame: StandaloneFrame) {
  const [top, right, bottom, left] = frame.pads;
  const l = (100 * left) / frame.width;
  const t = (100 * top) / frame.height;
  const r = 100 - (100 * right) / frame.width;
  const b = 100 - (100 * bottom) / frame.height;

  return {
    clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}% ${t}%, ${r}% ${t}%, ${r}% ${b}%, ${l}% ${b}%, ${l}% ${t}%)`,
  };
}

// Keep pointer coordinates in the original frame while the dragged path expands beyond it.
function previewBounds(base?: StandaloneFrame, next?: StandaloneFrame) {
  if (!base || !next || base === next) return;
  const dx = base.trim && next.trim ? next.trim.box[0] - base.trim.box[0] : 0;
  const dy = base.trim && next.trim ? next.trim.box[1] - base.trim.box[1] : 0;
  const left = dx + base.pads[3] - next.pads[3];
  const top = dy + base.pads[0] - next.pads[0];

  return {
    left: `${(100 * left) / base.width}%`,
    top: `${(100 * top) / base.height}%`,
    width: `${(100 * next.width) / base.width}%`,
    height: `${(100 * next.height) / base.height}%`,
  };
}

function OverflowOverlay({
  paint,
  auto,
  crop,
}: {
  paint?: StandaloneFrame;
  auto?: boolean;
  crop?: boolean;
}) {
  if (!paint || auto || crop || !paint.pads.some(Boolean)) return null;

  return (
    <>
      <div className={s.overflowHatch} style={overflowClip(paint)}>
        <div className={s.overflowStripes} style={innerBox(paint)} />
      </div>
      <div className={s.overflowShade} style={innerBox(paint)} />
    </>
  );
}

function CanvasBackdrop({
  mode,
  imageUrl,
  paint,
}: {
  mode: CanvasBg;
  imageUrl?: string;
  paint?: StandaloneFrame;
}) {
  const showChecker = paint && (mode === "checker" || mode === "image");
  return (
    <>
      {showChecker && <div className={s.checkerAnchor} style={innerBox(paint)} />}
      {mode === "image" && imageUrl && (
        <div className={s.bgImageWrap} style={paint ? innerBox(paint) : undefined}>
          <img className={s.bgImage} src={imageUrl} alt="" aria-hidden="true" />
        </div>
      )}
    </>
  );
}

function StageLayers({
  size,
  sources,
  scene,
  rendered,
  prepared,
  styles,
  paint,
  isoKey,
}: {
  sources: Source[];
  scene: number;
  size?: Video;
  rendered: Placement[];
  prepared?: CanvasWidget;
  styles: Project["styles"];
  paint?: StandaloneFrame;
  isoKey?: string;
}) {
  const isoDimmed = useMemo(
    () => (isoKey ? rendered.filter((i) => sourceKey(i.target) !== isoKey) : undefined),
    [rendered, isoKey],
  );
  const isoActive = useMemo(
    () => (isoKey ? rendered.filter((i) => sourceKey(i.target) === isoKey) : undefined),
    [rendered, isoKey],
  );

  return (
    <>
      {sources.map((src) => {
        const dimmed = isoKey !== undefined && sourceKey(src) !== isoKey;
        return (
          <div key={src.id} className={dimmed ? s.dimmed : undefined}>
            <SceneLayer src={src} scene={scene} />
          </div>
        );
      })}
      {isoKey && isoDimmed && isoActive ? (
        <>
          <div className={s.dimmed}>
            <Layers items={isoDimmed} styles={styles} frame={paint} size={size} />
          </div>
          <Layers items={isoActive} styles={styles} frame={paint} size={size} />
        </>
      ) : (
        <Layers prepared={prepared} items={rendered} styles={styles} frame={paint} size={size} />
      )}
    </>
  );
}

export function SceneSurface({
  studio,
  rendered,
  frames: { frame, paint, prepared, auto },
  canvasBg,
  isoKey,
}: {
  studio: { styles: Project["styles"]; canvasSize: Video; scene: number; layout?: WidgetLayout };
  rendered: Placement[];
  frames: {
    frame?: StandaloneFrame;
    paint?: StandaloneFrame;
    prepared?: CanvasWidget;
    auto?: boolean;
  };
  canvasBg: { mode: CanvasBg; imageUrl?: string };
  isoKey?: string;
}) {
  const { scenes } = useScenes();
  const { styles, canvasSize: size, scene, layout } = studio;
  const sources = scenes[scene]?.sources ?? [];
  const crop = !!layout && clipsLayout(layout);
  return (
    <div
      className={bg.scene}
      data-bg={canvasBg.mode === "image" ? "checker" : canvasBg.mode}
      data-anchored={
        paint && (canvasBg.mode === "checker" || canvasBg.mode === "image") ? "true" : undefined
      }
      style={previewBounds(frame, paint)}
    >
      <CanvasBackdrop mode={canvasBg.mode} imageUrl={canvasBg.imageUrl} paint={paint} />
      <OverflowOverlay paint={paint} auto={auto} crop={crop} />
      <StageLayers
        prepared={prepared}
        size={size}
        sources={sources}
        scene={scene}
        rendered={rendered}
        styles={styles}
        paint={paint}
        isoKey={isoKey}
      />
    </div>
  );
}

export function IsolateControl({
  layout,
  canIsolate,
  isolatedSource,
  onToggleIsolate,
}: {
  layout?: WidgetLayout;
  canIsolate?: boolean;
  isolatedSource?: Source;
  onToggleIsolate?: () => void;
}) {
  if (layout || !canIsolate || !onToggleIsolate) return null;

  return (
    <IconButton
      quiet={!isolatedSource}
      active={Boolean(isolatedSource)}
      aria-label="Isolate"
      title={isolatedSource ? "Show full scene" : "Isolate selected source"}
      onClick={onToggleIsolate}
    >
      <IconFocus size={24} />
    </IconButton>
  );
}
