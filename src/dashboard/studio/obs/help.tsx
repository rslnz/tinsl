import { useEffect, useId, useRef, useState } from "react";
import { IconHelp } from "../../ui/icons.js";
import s from "../journey.module.css";

export function Help({ label, children }: { label: string; children: string }) {
  const id = useId();

  const root = useRef<HTMLSpanElement>(null);
  const [mode, set] = useState<"hover" | "focus" | "pinned" | null>(null);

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
    <span ref={root} className={s.help}>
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
        onBlur={() => set(null)}
        onClick={() => set((prev) => (prev === "pinned" ? null : "pinned"))}
      >
        <IconHelp size={15} />
      </button>
      <span role="tooltip" hidden={!mode} id={id} className={s.tip}>
        {children}
      </span>
    </span>
  );
}
