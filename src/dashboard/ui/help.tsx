import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import s from "./help.module.css";
import { IconHelp, IconWarning } from "./icons.js";

function positionHint(node: HTMLElement, rect: DOMRect) {
  const margin = 8;
  const right = window.innerWidth - node.offsetWidth - margin;
  const bottom = window.innerHeight - node.offsetHeight - margin;
  const above = rect.top - node.offsetHeight - margin;
  let left = rect.right - node.offsetWidth;
  const top = above >= margin ? above : rect.bottom + margin;
  if (top > bottom && rect.right + margin <= right) left = rect.right + margin;
  else if (top > bottom && left - rect.width >= 2 * margin)
    left = rect.left - node.offsetWidth - margin;
  node.style.left = `${Math.max(margin, Math.min(left, right))}px`;
  node.style.top = `${Math.max(margin, Math.min(top, bottom))}px`;
}

export function Help({
  label,
  children,
  warning = false,
}: {
  label: string;
  children: string;
  warning?: boolean;
}) {
  const tip = useRef<HTMLSpanElement>(null);
  const id = useId();

  const root = useRef<HTMLSpanElement>(null);
  const [mode, set] = useState<"hover" | "focus" | "pinned" | null>(null);

  useLayoutEffect(() => {
    const node = tip.current;
    const anchor = root.current;
    if (!warning || !mode || !node || !anchor) return;
    // Fixed positioning keeps the hint outside the scrollable widget list.
    const place = () => positionHint(node, anchor.getBoundingClientRect());
    place();
    const observer = new ResizeObserver(place);
    observer.observe(node);
    const close = (event: Event) => {
      if (event.target === node) return;
      if (event.type === "scroll" && mode === "pinned") {
        place();
        return;
      }

      set(null);
    };

    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [warning, mode]);

  useEffect(() => {
    if (!mode) return;

    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) set(null);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      event.preventDefault();
      event.stopPropagation();
      set(null);
    }

    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", closeOnEscape, true);

    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [mode]);

  return (
    <span
      ref={root}
      className={s.help}
      data-warning={warning || undefined}
      onBlurCapture={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        set(null);
      }}
    >
      <button
        type="button"
        className={s.question}
        aria-label={label}
        aria-describedby={id}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") set((prev) => prev ?? "hover");
        }}
        onPointerLeave={() => set((prev) => (prev === "hover" ? null : prev))}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) set((prev) => prev ?? "focus");
        }}
        onClick={() => set((prev) => (prev === "pinned" ? null : "pinned"))}
      >
        {warning ? <IconWarning size={15} /> : <IconHelp size={15} />}
      </button>
      <span
        ref={tip}
        role="tooltip"
        tabIndex={mode === "pinned" ? -1 : undefined}
        hidden={!mode}
        data-pinned={mode === "pinned" || undefined}
        id={id}
        className={s.tip}
      >
        {children}
      </span>
    </span>
  );
}
