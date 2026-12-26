import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { Box } from "../../../shared/scene/scene.js";
import type { StandaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { canUseShortcut } from "../editor-controls.js";
import type { WidgetView } from "./zoom.js";

export const VIEWPORT_INSET = 48;

export type ViewportFrame = Video & Partial<Pick<StandaloneFrame, "pads" | "trim">>;

export function scrollToSheetPoint(
  node: HTMLDivElement | null,
  sheet: HTMLDivElement | null,
  target?: { x: number; y: number },
) {
  if (!node || !sheet) return;
  const sRect = node.getBoundingClientRect();
  const rect = sheet.getBoundingClientRect();
  const x =
    rect.left -
    sRect.left +
    node.scrollLeft +
    (target ? target.x : rect.width / 2) -
    node.clientWidth / 2;
  const y =
    rect.top -
    sRect.top +
    node.scrollTop +
    (target ? target.y : rect.height / 2) -
    node.clientHeight / 2;
  node.scrollTo(target ? x : Math.max(0, x), target ? y : Math.max(0, y));
}

function useSpaceHold(scroll: RefObject<HTMLDivElement | null>) {
  const [space, hold] = useState(false);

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

    const release = () => hold(false);
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") release();
    };

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);

    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [scroll]);

  return space;
}

export function usePan(scroll: RefObject<HTMLDivElement | null>) {
  const space = useSpaceHold(scroll);
  const start = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  return {
    "data-pan": space,
    onPointerDownCapture(event: React.PointerEvent<HTMLDivElement>) {
      if (
        start.current ||
        !event.isPrimary ||
        (event.button !== 1 && !(event.button === 0 && space))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      const node = event.currentTarget;
      start.current = {
        pointerId: event.pointerId,
        x: event.clientX + node.scrollLeft,
        y: event.clientY + node.scrollTop,
      };
      node.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
      if (
        !start.current ||
        start.current.pointerId !== event.pointerId ||
        !event.currentTarget.hasPointerCapture(event.pointerId)
      )
        return;
      event.currentTarget.scrollTo(
        start.current.x - event.clientX,
        start.current.y - event.clientY,
      );
    },
    onLostPointerCapture(event: React.PointerEvent<HTMLDivElement>) {
      if (start.current?.pointerId === event.pointerId) start.current = null;
    },
  };
}

type PadReserve = {
  box?: Box;
  top: number;
  right: number;
  bottom: number;
  left: number;
};

type AutoWorld = {
  key: string;
  view: WidgetView;
  x: number;
  y: number;
};

function autoPosition(
  frame: ViewportFrame,
  world: AutoWorld | null,
  available: Video | undefined,
  scale: number,
  key: string,
  view: WidgetView,
) {
  if (!available) return null;
  const centerPadX = Math.ceil((available.width + 2 * VIEWPORT_INSET - frame.width * scale) / 2);
  const centerPadY = Math.ceil((available.height + 2 * VIEWPORT_INSET - frame.height * scale) / 2);
  const padX = Math.max(VIEWPORT_INSET, Math.round(available.width * 0.45), centerPadX);
  const padY = Math.max(VIEWPORT_INSET, Math.round(available.height * 0.45), centerPadY);
  const originX = ((frame.pads?.[3] ?? 0) - (frame.trim?.box[0] ?? 0)) * scale;
  const originY = ((frame.pads?.[0] ?? 0) - (frame.trim?.box[1] ?? 0)) * scale;

  const reuse = world && world.key === key && world.view === view;
  const baseX = reuse ? world.x : padX + originX;
  const baseY = reuse ? world.y : padY + originY;

  const left = Math.max(VIEWPORT_INSET, baseX - originX);
  const top = Math.max(VIEWPORT_INSET, baseY - originY);

  return {
    world: { key, view, x: left + originX, y: top + originY },
    originX,
    originY,
    style: {
      marginLeft: left,
      marginTop: top,
      marginRight: padX,
      marginBottom: padY,
    },
  };
}

function padPeak(prev: number | undefined, next: number) {
  return prev === undefined ? next : Math.max(prev, next);
}

function balancePads(
  frame: ViewportFrame,
  reserve: PadReserve | null,
  active: boolean,
  scale: number,
) {
  if (!active || !frame.pads) return;
  const [pt, pr, pb, pl] = frame.pads;
  const box = frame.trim?.box;
  const ref = reserve?.box ?? box;
  const dx = box && ref ? ref[0] - box[0] : 0;
  const dy = box && ref ? ref[1] - box[1] : 0;
  const dw = box && ref ? box[0] + box[2] - (ref[0] + ref[2]) : 0;
  const dh = box && ref ? box[1] + box[3] - (ref[1] + ref[3]) : 0;
  const [top, right, bottom, left] = [pt + dy, pr + dw, pb + dh, pl + dx];

  // Track each edge independently so overflow on one side never shifts the canvas off-center.
  const maxTop = padPeak(reserve?.top, top);
  const maxRight = padPeak(reserve?.right, right);
  const maxBottom = padPeak(reserve?.bottom, bottom);
  const maxLeft = padPeak(reserve?.left, left);

  return {
    top: maxTop,
    right: maxRight,
    bottom: maxBottom,
    left: maxLeft,
    originX: (maxLeft - (ref?.[0] ?? 0)) * scale,
    originY: (maxTop - (ref?.[1] ?? 0)) * scale,
    style: {
      paddingTop: (maxTop - top) * scale,
      paddingRight: (maxRight - right) * scale,
      paddingBottom: (maxBottom - bottom) * scale,
      paddingLeft: (maxLeft - left) * scale,
    },
  };
}

function measureAnchor(
  node: HTMLDivElement,
  el: HTMLDivElement,
  innerX: number,
  innerY: number,
  key: string,
) {
  const sRect = node.getBoundingClientRect();
  const eRect = el.getBoundingClientRect();
  return { x: eRect.left - sRect.left + innerX, y: eRect.top - sRect.top + innerY, key };
}

export function useAnchor(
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
    if (node && el) anchor.current = measureAnchor(node, el, innerX, innerY, resetKey);
  };

  useLayoutEffect(() => {
    const node = scroll.current;
    const el = wrap.current;
    if (!node || !el) return;

    const current = measureAnchor(node, el, innerX, innerY, resetKey);
    const prev = anchor.current;
    let scrolled = false;
    if (prev && prev.key === resetKey) {
      const dx = current.x - prev.x;
      const dy = current.y - prev.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        node.scrollBy(dx, dy);
        scrolled = true;
      }
    }

    anchor.current = scrolled ? measureAnchor(node, el, innerX, innerY, resetKey) : current;
  }, [scroll, wrap, innerX, innerY, resetKey]);

  return capture;
}

function spacePadding(hasAutoPos: boolean, hasFocus: boolean, manual: boolean, available?: Video) {
  if (hasAutoPos) return { paddingInline: 0, paddingBlock: 0 };
  if (hasFocus && available) {
    return {
      paddingInline: Math.ceil(available.width / 2),
      paddingBlock: Math.ceil(available.height / 2),
    };
  }

  if (manual && available) {
    return {
      paddingInline: Math.max(VIEWPORT_INSET, Math.round(available.width * 0.45)),
      paddingBlock: Math.max(VIEWPORT_INSET, Math.round(available.height * 0.45)),
    };
  }

  return { paddingInline: VIEWPORT_INSET, paddingBlock: VIEWPORT_INSET };
}

export function useSheetLayout(
  vp: { available: Video | undefined; scale: number; view: WidgetView },
  frame: ViewportFrame,
  anchorKey: string,
  mode: { manual: boolean; auto: boolean; hasFocus: boolean },
) {
  const { available, scale, view } = vp;
  const { manual, auto, hasFocus } = mode;
  const baseTrimRef = useRef<({ key: string; view: WidgetView } & PadReserve) | null>(null);
  const autoWorldRef = useRef<AutoWorld | null>(null);
  const previous = baseTrimRef.current;
  const reserve = previous?.key === anchorKey && previous.view === view ? previous : null;
  const autoPos =
    manual && auto && !hasFocus
      ? autoPosition(frame, autoWorldRef.current, available, scale, anchorKey, view)
      : null;
  const pads = balancePads(frame, reserve, manual && !auto, scale);
  const nextAutoWorld = autoPos?.world ?? null;
  const nextReserve = pads
    ? {
        key: anchorKey,
        view,
        box: reserve?.box ?? frame.trim?.box,
        top: pads.top,
        right: pads.right,
        bottom: pads.bottom,
        left: pads.left,
      }
    : null;

  useLayoutEffect(() => {
    autoWorldRef.current = nextAutoWorld;
    baseTrimRef.current = nextReserve;
  });

  return {
    originX: autoPos?.originX ?? pads?.originX ?? 0,
    originY: autoPos?.originY ?? pads?.originY ?? 0,
    wrapStyle: autoPos?.style ?? pads?.style,
    spaceStyle: spacePadding(Boolean(autoPos), hasFocus, manual, available),
  };
}
