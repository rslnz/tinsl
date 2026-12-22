import {
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { type Box, H, W } from "../../../shared/scene/scene.js";
import type { StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { NavigationContext, useNavigationField } from "../../state/navigation.js";
import { Button } from "../../ui/button.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconMinus, IconPlus } from "../../ui/icons.js";
import { canUseShortcut } from "../editor-controls.js";
import { PreviewTools } from "../toolbar.js";
import s from "./widget-viewport.module.css";
import { fitScale, gestureScale, readView, type WidgetView, type Zoom, zoomStep } from "./zoom.js";

const inset = 24;

function usePan(scroll: RefObject<HTMLDivElement | null>) {
  const [space, hold] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.code !== "Space" ||
        !canUseShortcut(event)
      )
        return;

      if (
        event.target instanceof Element &&
        event.target.closest("button") &&
        !scroll.current?.matches(":hover")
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

function useWorkspaceSize(scroll: RefObject<HTMLDivElement | null>) {
  const [available, measure] = useState<Video>();
  useLayoutEffect(() => {
    const node = scroll.current;
    if (!node) return;

    const resize = () => {
      if (!node.offsetWidth || !node.offsetHeight) return;
      const width = Math.max(1, node.offsetWidth - 2 * inset);
      const height = Math.max(1, node.offsetHeight - 2 * inset);
      measure((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height },
      );
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);

    return () => observer.disconnect();
  }, [scroll]);

  return available;
}

function useZoom(frame: Video, canvasSize: Video, auto: boolean, view: WidgetView) {
  const scroll = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  const available = useWorkspaceSize(scroll);
  const fitKey = `${canvasSize.width}x${canvasSize.height}:${auto}`;
  const navigation = useContext(NavigationContext);
  const [saved] = useState(() => readView(navigation?.initial?.get("viewport"), fitKey));
  const [zoom, setZoom] = useState(saved?.zoom ?? view.zoom);
  const restored = useRef(false);
  const fitRef = useRef<{ key: string; available: Video; view: WidgetView; scale: number } | null>(
    null,
  );

  let fit = fitRef.current;
  // Recompute fit scale only when viewport or canvas configuration changes, not when moving decorations.
  if (
    zoom === "fit" &&
    available &&
    (!fit || fit.key !== fitKey || fit.available !== available || fit.view !== view)
  ) {
    const scale =
      !restored.current && saved?.width === available.width && saved.height === available.height
        ? saved.scale
        : fitScale(frame, available);
    fit = { key: fitKey, available, view, scale };
  } else if (zoom !== "fit") {
    fit = null;
  }

  useLayoutEffect(() => {
    fitRef.current = fit;
  }, [fit]);

  const scale = zoom === "fit" ? (fit?.scale ?? 1) : zoom;
  const focus = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!available || restored.current) return;
    restored.current = true;
    view.zoom = zoom;
    scroll.current?.scrollTo(saved?.x ?? view.x, saved?.y ?? view.y);
  }, [available, saved, view, zoom]);

  const snapshot = useCallback(() => {
    const node = scroll.current;
    return JSON.stringify({
      key: fitKey,
      zoom,
      scale,
      ...available,
      x: node?.offsetWidth ? node.scrollLeft : view.x,
      y: node?.offsetHeight ? node.scrollTop : view.y,
    });
  }, [available, fitKey, scale, view, zoom]);
  useNavigationField(
    "viewport",
    available ? snapshot : saved ? JSON.stringify({ ...saved, key: fitKey }) : undefined,
  );

  const change = useCallback(
    (next: Zoom, event?: WheelEvent) => {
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
    },
    [view, scale],
  );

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

  useLayoutEffect(() => {
    const node = scroll.current;
    if (!node) return;
    const wheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return;

      event.preventDefault();

      // Several trackpad events can arrive before React paints the next frame.
      const current = view.zoom === "fit" ? scale : view.zoom;
      const next = gestureScale(current, wheelPixels(event));
      if (next !== current) change(next, event);
    };

    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [change, scale, view]);

  useLayoutEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.altKey || !canUseShortcut(event)) return;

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

    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [change, scale]);

  return { scroll, sheet, zoom, scale, change, available };
}

type ViewportFrame = Video & Partial<Pick<StandaloneFrame, "pads" | "trim">>;

function balancePads(
  frame: ViewportFrame,
  reserve: { box?: Box; x: number; y: number },
  active: boolean,
  scale: number,
) {
  if (!active || !frame.pads) return;
  const [pt, pr, pb, pl] = frame.pads;
  const box = frame.trim?.box;
  const ref = reserve.box ?? box;
  const left = pl + (box && ref ? ref[0] - box[0] : 0);
  const right = pr + (box && ref ? box[0] + box[2] - (ref[0] + ref[2]) : 0);
  const top = pt + (box && ref ? ref[1] - box[1] : 0);
  const bottom = pb + (box && ref ? box[1] + box[3] - (ref[1] + ref[3]) : 0);

  // Retain space to scroll back to the same point even at the scroll limits.
  const x = Math.max(reserve.x, left, right);
  const y = Math.max(reserve.y, top, bottom);
  return {
    x,
    y,
    // Overflow on either side can move the original canvas within the wrapper.
    originX: (x - (ref?.[0] ?? 0)) * scale,
    originY: (y - (ref?.[1] ?? 0)) * scale,
    style: {
      paddingTop: (y - top) * scale,
      paddingRight: (x - right) * scale,
      paddingBottom: (y - bottom) * scale,
      paddingLeft: (x - left) * scale,
    },
  };
}

function useAnchor(
  scroll: RefObject<HTMLDivElement | null>,
  wrap: RefObject<HTMLDivElement | null>,
  innerX: number,
  innerY: number,
  resetKey: string,
) {
  const anchor = useRef<{ x: number; y: number; key: string } | null>(null);

  const capture = () => {
    const node = scroll.current;
    const el = wrap.current;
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
    const el = wrap.current;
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
  }, [scroll, wrap, innerX, innerY, resetKey]);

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
  const baseTrimRef = useRef<{
    key: string;
    view: WidgetView;
    x: number;
    y: number;
    box?: Box;
  } | null>(null);
  const previous = baseTrimRef.current;
  const reserve =
    previous?.key === anchorKey && previous.view === view
      ? previous
      : { key: anchorKey, view, box: frame.trim?.box, x: 0, y: 0 };
  const pads = balancePads(frame, reserve, manual, scale);
  useLayoutEffect(() => {
    baseTrimRef.current = pads ? { ...reserve, x: pads.x, y: pads.y } : reserve;
  });

  const wrap = useRef<HTMLDivElement>(null);
  const captureAnchor = useAnchor(scroll, wrap, pads?.originX ?? 0, pads?.originY ?? 0, anchorKey);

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
            if (!currentTarget.offsetWidth || !currentTarget.offsetHeight) return;
            view.x = currentTarget.scrollLeft;
            view.y = currentTarget.scrollTop;
            captureAnchor();
          }}
        >
          <div className={s.space} style={{ paddingInline: padX, paddingBlock: padY }}>
            <div ref={wrap} className={s.sheetWrap} style={pads?.style}>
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
        <div className={s.details}>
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
        </div>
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
