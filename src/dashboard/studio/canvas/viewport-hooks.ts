import {
  type RefObject,
  useCallback,
  useContext,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import { type Box, H, W } from "../../../shared/scene/scene.js";
import { NavigationContext, useNavigationField } from "../../state/navigation.js";
import { canUseShortcut } from "../editor-controls.js";
import { scrollToSheetPoint, VIEWPORT_INSET, type ViewportFrame } from "./viewport-layout.js";
import { fitScale, gestureScale, readView, type WidgetView, type Zoom, zoomStep } from "./zoom.js";

const centeredViews = new WeakSet<WidgetView>();

type ZoomFocus = { x: number; y: number; left: number; top: number };

interface ZoomContext {
  scroll: RefObject<HTMLDivElement | null>;
  sheet: RefObject<HTMLDivElement | null>;
  available: Video | undefined;
  viewKey: string;
  fitKey: string;
  zoom: Zoom;
  view: WidgetView;
  saved: ReturnType<typeof readView>;
  restored: RefObject<boolean>;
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
      const width = Math.max(1, node.offsetWidth - 2 * VIEWPORT_INSET);
      const height = Math.max(1, node.offsetHeight - 2 * VIEWPORT_INSET);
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

function useZoomEvents(
  scroll: RefObject<HTMLDivElement | null>,
  view: WidgetView,
  scale: number,
  change: (next: Zoom, point?: { clientX: number; clientY: number }) => void,
) {
  const applyWheel = useEffectEvent(
    (total: number, point: { clientX: number; clientY: number } | undefined) => {
      const current = view.zoom === "fit" ? scale : view.zoom;
      const next = gestureScale(current, total);
      if (next !== current) change(next, point);
    },
  );

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || !canUseShortcut(event)) return;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      change(zoomStep(scale, 1));
    } else if (event.key === "-") {
      event.preventDefault();
      change(zoomStep(scale, -1));
    } else if (event.key === "0") {
      event.preventDefault();
      change("fit");
    }
  });

  useLayoutEffect(() => {
    const node = scroll.current;
    if (!node) return;
    let raf = 0;
    let delta = 0;
    let point: { clientX: number; clientY: number } | undefined;

    const flush = () => {
      raf = 0;
      const total = delta;
      delta = 0;
      if (total) applyWheel(total, point);
    };

    const wheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return;
      event.preventDefault();
      delta += wheelPixels(event);
      point = { clientX: event.clientX, clientY: event.clientY };
      if (!raf) raf = window.requestAnimationFrame(flush);
    };

    node.addEventListener("wheel", wheel, { passive: false });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      node.removeEventListener("wheel", wheel);
    };
  }, [scroll]);

  useLayoutEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function useFitScale(ctx: ZoomContext, frame: Video) {
  const { fitKey, zoom, available, view, saved, restored } = ctx;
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

  return zoom === "fit" ? (fit?.scale ?? 1) : zoom;
}

function useZoomScroll(
  ctx: ZoomContext,
  scale: number,
  recenter: RefObject<boolean>,
  focus: RefObject<ZoomFocus | null>,
) {
  const { scroll, sheet, available, fitKey, zoom, view, saved, restored } = ctx;
  const prevFitKey = useRef(fitKey);
  const prevAvailable = useRef(available);

  useLayoutEffect(() => {
    if (!available || restored.current) return;

    restored.current = true;
    prevFitKey.current = fitKey;
    prevAvailable.current = available;
    view.zoom = zoom;

    if (saved) {
      centeredViews.add(view);
      scroll.current?.scrollTo(saved.x, saved.y);
    } else if (!centeredViews.has(view)) {
      centeredViews.add(view);
      scrollToSheetPoint(scroll.current, sheet.current);
    } else {
      scroll.current?.scrollTo(view.x, view.y);
    }
  }, [available, fitKey, restored, saved, scroll, sheet, view, zoom]);

  useLayoutEffect(() => {
    if (!available || !restored.current) return;

    const resized =
      zoom === "fit" &&
      (prevAvailable.current?.width !== available.width ||
        prevAvailable.current?.height !== available.height);
    if (!recenter.current && prevFitKey.current === fitKey && !resized) return;

    recenter.current = false;
    prevFitKey.current = fitKey;
    prevAvailable.current = available;
    scrollToSheetPoint(scroll.current, sheet.current);
  }, [available, fitKey, recenter, restored, scroll, sheet, zoom]);

  useLayoutEffect(() => {
    const anchor = focus.current;
    const rect = sheet.current?.getBoundingClientRect();
    if (!anchor || !rect) return;

    focus.current = null;
    scroll.current?.scrollBy(
      rect.left + anchor.x * scale - anchor.left,
      rect.top + anchor.y * scale - anchor.top,
    );
  }, [focus, scale, scroll, sheet]);
}

function useViewportSnapshot(ctx: ZoomContext, scale: number) {
  const { scroll, available, viewKey, zoom, view, saved } = ctx;
  const snapshot = useCallback(() => {
    const node = scroll.current;
    return JSON.stringify({
      key: viewKey,
      zoom,
      scale,
      ...available,
      x: node?.offsetWidth ? node.scrollLeft : view.x,
      y: node?.offsetHeight ? node.scrollTop : view.y,
    });
  }, [available, viewKey, scale, scroll, view, zoom]);

  useNavigationField(
    "viewport",
    available ? snapshot : saved ? JSON.stringify({ ...saved, key: viewKey }) : undefined,
  );
}

export function useZoom(frame: Video, canvasSize: Video, auto: boolean, view: WidgetView) {
  const scroll = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const available = useWorkspaceSize(scroll);

  const viewKey = `${canvasSize.width}x${canvasSize.height}:${auto}`;
  const navigation = useContext(NavigationContext);
  const [saved] = useState(() => readView(navigation?.initial?.get("viewport"), viewKey));
  const [zoom, setZoom] = useState(saved?.zoom ?? view.zoom);
  const [fitVersion, setFitVersion] = useState(0);
  const fitKey = fitVersion ? `${viewKey}:${fitVersion}` : viewKey;

  const restored = useRef(false);
  const focus = useRef<ZoomFocus | null>(null);
  const recenter = useRef(false);

  const ctx: ZoomContext = {
    scroll,
    sheet,
    available,
    viewKey,
    fitKey,
    zoom,
    view,
    saved,
    restored,
  };

  const scale = useFitScale(ctx, frame);
  useZoomScroll(ctx, scale, recenter, focus);
  useViewportSnapshot(ctx, scale);

  const change = useCallback(
    (next: Zoom, point?: { clientX: number; clientY: number }) => {
      const node = scroll.current;
      const rect = sheet.current?.getBoundingClientRect();
      if (!node || !rect) return;

      if (next === view.zoom) {
        if (next === "fit") {
          recenter.current = true;
          setFitVersion((v) => v + 1);
        }

        return;
      }

      const bounds = node.getBoundingClientRect();
      const left = point?.clientX ?? bounds.left + node.clientWidth / 2;
      const top = point?.clientY ?? bounds.top + node.clientHeight / 2;
      focus.current =
        next === "fit" || next === scale
          ? null
          : { x: (left - rect.left) / scale, y: (top - rect.top) / scale, left, top };

      if (next === "fit") recenter.current = true;
      view.zoom = next;
      setZoom(next);
    },
    [view, scale],
  );

  useZoomEvents(scroll, view, scale, change);

  return { scroll, sheet, zoom, scale, change, available, fitVersion, view };
}

type ZoomState = ReturnType<typeof useZoom>;

export function useFocusBox(vp: ZoomState, frame: ViewportFrame, focusBox?: Box) {
  const { available, scale, view, change, scroll, sheet } = vp;
  const focusKey = focusBox?.join(",");
  const pendingCenter = useRef<{ cx: number; cy: number; scale: number } | null>(null);
  const prevFocus = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    if (prevFocus.current === focusKey) return;
    if (focusBox && !available) return;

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
    if (!focusKey || !target || scale !== target.scale) return;
    pendingCenter.current = null;
    scrollToSheetPoint(scroll.current, sheet.current, {
      x: target.cx * scale,
      y: target.cy * scale,
    });
  }, [focusKey, scale, scroll, sheet]);
}
