import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { type Box, H, W } from "../../../shared/scene/scene.js";
import type { StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconMinus, IconPlus } from "../../ui/icons.js";
import { PreviewTools } from "../toolbar.js";
import s from "./widget-viewport.module.css";
import { fitScale, gestureScale, type WidgetView, type Zoom, zoomStep } from "./zoom.js";

const inset = 24;

function usePan(scroll: RefObject<HTMLDivElement | null>) {
  const [space, hold] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (
        event.code !== "Space" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;

      if (
        event.target instanceof Element &&
        (event.target.closest("input,textarea,select,[contenteditable]") ||
          (event.target.closest("button") && !scroll.current?.matches(":hover")))
      )
        return;

      event.preventDefault();
      hold(true);
    }

    function release() {
      hold(false);
    }

    function up(event: KeyboardEvent) {
      if (event.code === "Space") release();
    }

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);

    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [scroll]);

  return {
    "data-pan": space,
    onPointerDownCapture(event: React.PointerEvent<HTMLDivElement>) {
      if (event.button !== 1 && !(event.button === 0 && space)) return;
      event.preventDefault();
      event.stopPropagation();
      const node = event.currentTarget;
      start.current = { x: event.clientX + node.scrollLeft, y: event.clientY + node.scrollTop };
      node.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
      if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      event.currentTarget.scrollTo(
        start.current.x - event.clientX,
        start.current.y - event.clientY,
      );
    },
    onLostPointerCapture() {
      start.current = null;
    },
  };
}

function wheelPixels(event: WheelEvent) {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 16;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * window.innerHeight;

  return event.deltaY;
}

function useZoom(frame: Video, canvasSize: Video, auto: boolean, view: WidgetView) {
  const scroll = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(view.zoom);
  const [available, measure] = useState<Video>();
  const fitKey = `${canvasSize.width}x${canvasSize.height}:${auto}`;
  const fitRef = useRef<{ key: string; available: Video; view: WidgetView; scale: number } | null>(
    null,
  );

  // Recompute fit scale only when viewport or canvas configuration changes, not when moving decorations.
  if (
    zoom === "fit" &&
    available &&
    (!fitRef.current ||
      fitRef.current.key !== fitKey ||
      fitRef.current.available !== available ||
      fitRef.current.view !== view)
  ) {
    fitRef.current = { key: fitKey, available, view, scale: fitScale(frame, available) };
  } else if (zoom !== "fit") {
    fitRef.current = null;
  }

  const scale = zoom === "fit" ? (fitRef.current?.scale ?? 1) : zoom;
  const focus = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const node = scroll.current;
    if (!node) return;

    const resize = () => {
      const width = Math.max(1, node.offsetWidth - 2 * inset);
      const height = Math.max(1, node.offsetHeight - 2 * inset);
      measure((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height },
      );
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    node.scrollTo(view.x, view.y);

    return () => observer.disconnect();
  }, [view]);

  function change(next: Zoom, event?: WheelEvent) {
    const node = scroll.current;
    const rect = sheet.current?.getBoundingClientRect();
    if (!node || !rect || next === view.zoom) return;

    const bounds = node.getBoundingClientRect();
    const left = event?.clientX ?? bounds.left + node.clientWidth / 2;
    const top = event?.clientY ?? bounds.top + node.clientHeight / 2;
    focus.current =
      next === "fit" || next === scale
        ? null
        : { x: (left - rect.left) / scale, y: (top - rect.top) / scale, left, top };
    view.zoom = next;
    setZoom(next);
  }

  useLayoutEffect(() => {
    const anchor = focus.current;
    const rect = sheet.current?.getBoundingClientRect();
    if (!anchor || !rect) return;

    focus.current = null;
    scroll.current?.scrollBy(
      rect.left + anchor.x * scale - anchor.left,
      rect.top + anchor.y * scale - anchor.top,
    );
  }, [scale]);

  const onWheel = useRef<(event: WheelEvent) => void>(undefined);
  onWheel.current = (event: WheelEvent) => {
    if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return;

    event.preventDefault();

    // Several trackpad events can arrive before React paints the next frame.
    const current = view.zoom === "fit" ? scale : view.zoom;
    const next = gestureScale(current, wheelPixels(event));
    if (next !== current) change(next, event);
  };

  useEffect(() => {
    const node = scroll.current;
    if (!node) return;

    const wheel = (event: WheelEvent) => onWheel.current?.(event);
    node.addEventListener("wheel", wheel, { passive: false });

    return () => node.removeEventListener("wheel", wheel);
  }, []);

  const onKey = useRef<(event: KeyboardEvent) => void>(undefined);
  onKey.current = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      document.querySelector('dialog[open],[role="dialog"],[role="menu"]') ||
      (event.target instanceof Element &&
        event.target.closest("input,select,textarea,[contenteditable]"))
    )
      return;

    const key = event.key;
    if (key === "+" || key === "=") {
      event.preventDefault();
      change(zoomStep(scale, 1));
    } else if (key === "-") {
      event.preventDefault();
      change(zoomStep(scale, -1));
    } else if (key === "0") {
      event.preventDefault();
      change("fit");
    }
  };

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => onKey.current?.(event);
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);

  return { scroll, sheet, zoom, scale, change, available };
}

type ViewportFrame = Video & Partial<Pick<StandaloneFrame, "pads" | "trim">>;

function balancePads(
  frame: ViewportFrame,
  baseBox: Box | undefined,
  active: boolean,
  scale: number,
) {
  if (!active || !frame.pads) return;
  const [pt, pr, pb, pl] = frame.pads;
  const box = frame.trim?.box;
  const ref = baseBox ?? box;
  const left = pl + (box && ref ? ref[0] - box[0] : 0);
  const right = pr + (box && ref ? box[0] + box[2] - (ref[0] + ref[2]) : 0);
  const top = pt + (box && ref ? ref[1] - box[1] : 0);
  const bottom = pb + (box && ref ? box[1] + box[3] - (ref[1] + ref[3]) : 0);

  return {
    paddingTop: Math.max(0, bottom - top) * scale,
    paddingRight: Math.max(0, left - right) * scale,
    paddingBottom: Math.max(0, top - bottom) * scale,
    paddingLeft: Math.max(0, right - left) * scale,
  };
}

function useAnchor(
  scroll: RefObject<HTMLDivElement | null>,
  sheet: RefObject<HTMLDivElement | null>,
  frame: ViewportFrame,
  scale: number,
  resetKey: string,
) {
  const innerX = (frame.pads ? frame.pads[3] - (frame.trim?.box[0] ?? 0) : 0) * scale;
  const innerY = (frame.pads ? frame.pads[0] - (frame.trim?.box[1] ?? 0) : 0) * scale;
  const anchor = useRef<{ x: number; y: number; key: string } | null>(null);

  const capture = () => {
    const node = scroll.current;
    const el = sheet.current;
    if (!node || !el) return;
    const sRect = node.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    anchor.current = {
      x: eRect.left - sRect.left + innerX,
      y: eRect.top - sRect.top + innerY,
      key: resetKey,
    };
  };

  useLayoutEffect(() => {
    const node = scroll.current;
    const el = sheet.current;
    if (!node || !el) return;

    const sRect = node.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const x = eRect.left - sRect.left + innerX;
    const y = eRect.top - sRect.top + innerY;
    const prev = anchor.current;

    if (prev && prev.key === resetKey) {
      const dx = x - prev.x;
      const dy = y - prev.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) node.scrollBy(dx, dy);
    }

    const next = el.getBoundingClientRect();
    anchor.current = {
      x: next.left - sRect.left + innerX,
      y: next.top - sRect.top + innerY,
      key: resetKey,
    };
  }, [scroll, sheet, innerX, innerY, resetKey]);

  return capture;
}

interface Props {
  view: WidgetView;
  frame: ViewportFrame;
  canvasSize: Video;
  auto?: boolean;
  manual?: boolean;
  compare?: (active: boolean) => void;
  focusBox?: Box;
  extraControls?: ReactNode;
  children: ReactNode;
  tools: ReactNode;
  replay: () => void;
}

export function WidgetViewport({
  view,
  frame,
  canvasSize,
  auto = false,
  manual = true,
  compare,
  focusBox,
  extraControls,
  children,
  tools,
  replay,
}: Props) {
  const { scroll, sheet, scale, zoom, change, available } = useZoom(frame, canvasSize, auto, view);
  const pan = usePan(scroll);
  const smaller = zoomStep(scale, -1);
  const larger = zoomStep(scale, 1);
  const percent = Math.round(scale * 1000) / 10;
  const pendingCenter = useRef<{ cx: number; cy: number; scale: number } | null>(null);
  const prevFocus = useRef<string | undefined>(undefined);
  const focusKey = focusBox?.join(",");
  const anchorKey = `${canvasSize.width}x${canvasSize.height}:${auto}:${scale}:${focusKey ?? ""}`;
  const baseTrimRef = useRef<{ key: string; view: WidgetView; box?: Box } | null>(null);
  if (
    !baseTrimRef.current ||
    baseTrimRef.current.key !== anchorKey ||
    baseTrimRef.current.view !== view
  ) {
    baseTrimRef.current = { key: anchorKey, view, box: frame.trim?.box };
  }

  const captureAnchor = useAnchor(scroll, sheet, frame, scale, anchorKey);

  const padX = focusBox && available ? Math.ceil(available.width / 2) : inset;
  const padY = focusBox && available ? Math.ceil(available.height / 2) : inset;

  useLayoutEffect(() => {
    if (prevFocus.current === focusKey) return;
    prevFocus.current = focusKey;
    if (!focusBox || !available) {
      pendingCenter.current = null;
      if (view.zoom !== "fit") change("fit");
      return;
    }

    const boxW = Math.max(24, (focusBox[2] / W) * frame.width);
    const boxH = Math.max(24, (focusBox[3] / H) * frame.height);
    const next = Math.min(
      4,
      Math.max(0.25, Math.min(available.width / (boxW * 1.3), available.height / (boxH * 1.3))),
    );
    pendingCenter.current = {
      cx: ((focusBox[0] + focusBox[2] / 2) / W) * frame.width,
      cy: ((focusBox[1] + focusBox[3] / 2) / H) * frame.height,
      scale: next,
    };
    change(next);
  }, [focusKey, focusBox, available, frame.width, frame.height, view, change]);

  useLayoutEffect(() => {
    const target = pendingCenter.current;
    const node = scroll.current;
    const sheetNode = sheet.current;
    if (!focusKey || !target || !node || !sheetNode || scale !== target.scale) return;

    pendingCenter.current = null;
    const scrollRect = node.getBoundingClientRect();
    const sheetRect = sheetNode.getBoundingClientRect();
    const sheetLeft = sheetRect.left - scrollRect.left + node.scrollLeft;
    const sheetTop = sheetRect.top - scrollRect.top + node.scrollTop;
    node.scrollTo(
      sheetLeft + target.cx * scale - node.clientWidth / 2,
      sheetTop + target.cy * scale - node.clientHeight / 2,
    );
  }, [focusKey, scale, scroll, sheet]);

  const expanded =
    manual && !auto && (frame.width !== canvasSize.width || frame.height !== canvasSize.height);

  return (
    <>
      <div className={s.workspace}>
        <div
          ref={scroll}
          className={s.scroll}
          {...pan}
          onScroll={({ currentTarget }) => {
            view.x = currentTarget.scrollLeft;
            view.y = currentTarget.scrollTop;
            captureAnchor();
          }}
        >
          <div className={s.space} style={{ paddingInline: padX, paddingBlock: padY }}>
            <div
              className={s.sheetWrap}
              style={balancePads(frame, baseTrimRef.current.box, manual, scale)}
            >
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
        <div className={s.tools}>{tools}</div>
      </div>
      <PreviewTools manual={manual} replay={replay} compare={compare}>
        <span
          className={s.dimensions}
          title={
            expanded
              ? `Includes margin beyond ${canvasSize.width} × ${canvasSize.height} for decorations past edges`
              : undefined
          }
        >
          {frame.width} × {frame.height}
        </span>
        {extraControls}
        <div className={s.controls}>
          <IconButton
            quiet
            aria-label="Zoom out"
            title="Zoom out (-)"
            disabled={scale === smaller}
            onClick={() => change(smaller)}
          >
            <IconMinus size={15} />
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
            <IconPlus size={15} />
          </IconButton>
        </div>
      </PreviewTools>
    </>
  );
}
