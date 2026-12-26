import {
  autoUpdate,
  type ComputePositionReturn,
  computePosition,
  detectOverflow,
  flip,
  type Middleware,
  offset,
  type Placement,
  shift,
  size,
} from "@floating-ui/dom";

const margin = 8;
const viewport = { padding: margin, boundary: [] };
const flipSides = flip({ ...viewport, crossAxis: false, flipAlignment: false });
const keepInView = shift({ ...viewport, crossAxis: true });

function position(
  anchor: HTMLElement,
  panel: HTMLElement,
  placement: Placement,
  middleware: Middleware[],
  placed?: (result: ComputePositionReturn) => void,
  hidden?: () => void,
) {
  let version = 0;
  panel.style.visibility = "hidden";

  const stop = autoUpdate(anchor, panel, async () => {
    const request = ++version;
    if (!anchor.getClientRects().length) return hidden?.();

    const result = await computePosition(anchor, panel, {
      strategy: "fixed",
      placement,
      middleware,
    });
    // A newer layout or a dismissal can precede an asynchronous measurement.
    if (version !== request) return;

    panel.style.left = `${result.x}px`;
    panel.style.top = `${result.y}px`;
    panel.style.visibility = "visible";
    placed?.(result);
  });

  return () => {
    version++;
    stop();
  };
}

export type MenuSide = "top" | "bottom" | "detached";

export function positionMenu(
  anchor: HTMLButtonElement,
  menu: HTMLDivElement,
  align: "left" | "right",
  matchWidth: boolean,
  placed: (side: MenuSide) => void,
  close: () => void,
) {
  const joined = (width: number, target: number) => matchWidth && width <= target + 1;
  const gap = offset(({ rects }) => (joined(rects.floating.width, rects.reference.width) ? -1 : 4));
  const fit = size({
    ...viewport,
    apply({ rects, availableHeight }) {
      if (matchWidth) menu.style.minWidth = `${rects.reference.width}px`;
      const limit = Math.min(window.innerHeight - 2 * margin, Math.max(120, availableHeight));
      menu.style.maxHeight = `${limit}px`;
    },
  });

  return position(
    anchor,
    menu,
    align === "left" ? "bottom-start" : "bottom-end",
    [gap, flipSides, fit, keepInView],
    ({ placement }) => {
      if (!joined(menu.offsetWidth, anchor.getBoundingClientRect().width))
        return placed("detached");
      placed(placement.startsWith("top") ? "top" : "bottom");
    },
    close,
  );
}

// If neither side fits, cover the parent menu and offer a Back action.
const coverParent: Middleware = {
  name: "coverParent",
  async fn(state) {
    const { left, right } = await detectOverflow(state, viewport);
    if (left <= 0 && right <= 0) return {};
    return { x: state.rects.reference.x, data: { back: true } };
  },
};

export function positionSubmenu(
  anchor: HTMLButtonElement,
  list: HTMLFieldSetElement,
  placed: (back: boolean) => void,
) {
  return position(
    anchor,
    list,
    "right-start",
    [offset({ mainAxis: 4, crossAxis: -4 }), flipSides, coverParent, keepInView],
    ({ middlewareData }) => placed(Boolean(middlewareData.coverParent?.back)),
  );
}

export function positionHint(
  anchor: HTMLElement,
  tip: HTMLSpanElement,
  kind: "warning" | "shared",
  dismiss: () => void,
  pinned = false,
) {
  const warning = kind === "warning";
  const sides = warning
    ? flip({
        ...viewport,
        crossAxis: false,
        fallbackPlacements: ["bottom-end", "right-start", "left-start"],
      })
    : flipSides;
  const placement = warning
    ? "top-end"
    : anchor.getBoundingClientRect().top > 72
      ? "top-start"
      : "bottom-start";
  const stop = position(
    anchor,
    tip,
    placement,
    [offset(warning ? 8 : 6), sides, keepInView],
    undefined,
    dismiss,
  );
  const onScroll = (event: Event) => {
    if (!pinned && event.target !== tip) dismiss();
  };

  window.addEventListener("resize", dismiss);
  window.addEventListener("scroll", onScroll, true);
  return () => {
    stop();
    window.removeEventListener("resize", dismiss);
    window.removeEventListener("scroll", onScroll, true);
  };
}
