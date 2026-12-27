import { type ReactNode, useRef } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { Box } from "../../../shared/scene/scene.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconMinus, IconPlus } from "../../ui/icons.js";
import { useFocusBox, useZoom } from "./viewport-hooks.js";
import { useAnchor, usePan, useSheetLayout, type ViewportFrame } from "./viewport-layout.js";
import s from "./widget-viewport.module.css";
import { type WidgetView, type Zoom, zoomStep } from "./zoom.js";

interface Props {
  view: WidgetView;
  frame: ViewportFrame;
  canvasSize: Video;
  auto?: boolean;
  manual?: boolean;
  focusBox?: Box;
  leftControls?: ReactNode;
  rightControls?: ReactNode;
  children: ReactNode;
  topTools?: ReactNode;
}

function ZoomControls({
  scale,
  zoom,
  change,
}: {
  scale: number;
  zoom: Zoom;
  change: (next: Zoom) => void;
}) {
  const smaller = zoomStep(scale, -1);
  const larger = zoomStep(scale, 1);
  const percent = Math.round(scale * 1000) / 10;

  return (
    <div className={s.controls}>
      <IconButton
        quiet
        aria-label="Zoom out"
        title="Zoom out (-)"
        disabled={scale === smaller}
        onClick={() => change(smaller)}
      >
        <IconMinus size={16} />
      </IconButton>
      <Button
        quiet
        className={s.percent}
        title={zoom === 1 ? "Fit to workspace (0)" : "Actual size (100%)"}
        onClick={() => change(zoom === 1 ? "fit" : 1)}
      >
        {percent}%
      </Button>
      <IconButton
        quiet
        aria-label="Zoom in"
        title="Zoom in (+)"
        disabled={scale === larger}
        onClick={() => change(larger)}
      >
        <IconPlus size={16} />
      </IconButton>
    </div>
  );
}

export function WidgetViewport({
  view,
  frame,
  canvasSize,
  auto = false,
  manual = true,
  focusBox,
  leftControls,
  rightControls,
  children,
  topTools,
}: Props) {
  const vp = useZoom(frame, canvasSize, auto, view);
  const { scroll, sheet, scale, zoom, change, available, fitVersion } = vp;
  const pan = usePan(scroll);

  const focusKey = focusBox?.join(",");
  const fitSize = zoom === "fit" && available ? `${available.width}x${available.height}` : "";
  const anchorKey = `${canvasSize.width}x${canvasSize.height}:${auto}:${scale}:${focusKey ?? ""}:${fitSize}:${fitVersion}`;

  const sheetLayout = useSheetLayout(vp, frame, anchorKey, {
    manual,
    auto,
    hasFocus: Boolean(focusBox),
  });

  const wrap = useRef<HTMLDivElement>(null);
  const captureAnchor = useAnchor(
    scroll,
    wrap,
    sheetLayout.originX,
    sheetLayout.originY,
    anchorKey,
  );

  useFocusBox(vp, frame, focusBox);

  return (
    <div className={s.workspace}>
      <div
        ref={scroll}
        className={s.scroll}
        {...pan}
        onScroll={({ currentTarget }) => {
          if (!currentTarget.offsetWidth || !currentTarget.offsetHeight) return;
          view.x = currentTarget.scrollLeft;
          view.y = currentTarget.scrollTop;
          captureAnchor();
        }}
      >
        <div className={s.space} style={sheetLayout.spaceStyle}>
          <div ref={wrap} className={s.sheetWrap} style={sheetLayout.wrapStyle}>
            <div
              ref={sheet}
              className={s.sheet}
              style={{
                width: Math.max(1, frame.width * scale),
                height: Math.max(1, frame.height * scale),
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
      {topTools && <div className={s.topTools}>{topTools}</div>}
      <div className={s.bottomBar}>
        {leftControls && <div className={s.leftControls}>{leftControls}</div>}
        <ZoomControls scale={scale} zoom={zoom} change={change} />
        {rightControls && <div className={s.rightControls}>{rightControls}</div>}
      </div>
    </div>
  );
}
