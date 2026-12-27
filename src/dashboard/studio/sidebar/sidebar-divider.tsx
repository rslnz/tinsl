import { useLayoutEffect, useRef, useState } from "react";
import type { Session } from "../session.js";
import s from "../studio.module.css";

function panelHeight(divider: HTMLInputElement) {
  return Math.round(divider.previousElementSibling?.getBoundingClientRect().height ?? 0);
}

function fixedSiblings(panel: HTMLElement, head: HTMLElement, divider: HTMLInputElement) {
  return Array.from(panel.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      child !== head &&
      child !== divider &&
      !child.dataset.viewScroll,
  );
}

function navigationLimit(panel: HTMLElement, head: HTMLElement, divider: HTMLInputElement): number {
  const style = getComputedStyle(panel);
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const available = panel.clientHeight - padding;

  let fixed = 0;
  for (const child of fixedSiblings(panel, head, divider)) {
    const cs = getComputedStyle(child);
    fixed += child.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
  }

  // Leave room for two rows below the divider.
  const reserved =
    divider.offsetHeight + fixed + 2 * parseFloat(style.getPropertyValue("--row-height"));

  return Math.max(32, Math.floor(Math.min(available * 0.76, available - reserved)));
}

function useDividerBounds() {
  const ref = useRef<HTMLInputElement>(null);
  const [bounds, setBounds] = useState({ height: 0, max: 0, collapsed: false });

  useLayoutEffect(() => {
    const divider = ref.current;
    const panel = divider?.parentElement;
    const head = divider?.previousElementSibling;
    if (!divider || !panel || !(head instanceof HTMLElement)) return;

    const observer = new ResizeObserver(() => {
      const max = navigationLimit(panel, head, divider);
      head.style.setProperty("--nav-limit", `${max}px`);

      const collapsed = getComputedStyle(divider).pointerEvents === "none";
      setBounds({ height: panelHeight(divider), max, collapsed });
    });

    observer.observe(panel);
    observer.observe(head);
    for (const child of fixedSiblings(panel, head, divider)) observer.observe(child);

    return () => observer.disconnect();
  }, []);

  return { ref, bounds };
}

export function Divider({ sidebar }: Pick<Session, "sidebar">) {
  const { ref, bounds } = useDividerBounds();
  const drag = useRef<{ y: number; height: number } | null>(null);

  function clamp(height: number) {
    return Math.max(32, Math.min(bounds.max, height));
  }

  return (
    <input
      ref={ref}
      type="range"
      className={s.divider}
      aria-label="Navigation height"
      aria-orientation="vertical"
      disabled={bounds.collapsed}
      min={32}
      max={Math.max(32, bounds.max)}
      value={bounds.height}
      onChange={(event) => {
        if (!bounds.collapsed) sidebar.resize(Math.round(event.target.valueAsNumber));
      }}
      onPointerDown={(event) => {
        if (bounds.collapsed || event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();

        drag.current = { y: event.clientY, height: panelHeight(event.currentTarget) };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;

        const head = event.currentTarget.previousElementSibling;
        if (head instanceof HTMLElement) {
          head.style.setProperty(
            "--nav-height",
            `${Math.round(clamp(start.height + (event.clientY - start.y)))}px`,
          );
        }
      }}
      onLostPointerCapture={(event) => {
        const start = drag.current;
        drag.current = null;
        if (!start) return;

        const height = panelHeight(event.currentTarget);
        if (height !== start.height) {
          sidebar.resize(height);
          return;
        }

        const head = event.currentTarget.previousElementSibling;
        if (head instanceof HTMLElement) {
          if (sidebar.height) head.style.setProperty("--nav-height", `${sidebar.height}px`);
          else head.style.removeProperty("--nav-height");
        }
      }}
      onKeyDown={(event) => {
        if (bounds.collapsed || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
        event.preventDefault();

        const delta = event.key === "ArrowUp" ? -8 : 8;
        sidebar.resize(Math.round(clamp(panelHeight(event.currentTarget) + delta)));
      }}
      onDoubleClick={() => {
        const head = ref.current?.previousElementSibling;
        if (head instanceof HTMLElement) head.style.removeProperty("--nav-height");
        sidebar.resize(undefined);
      }}
    />
  );
}
