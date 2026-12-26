import { useId, useLayoutEffect, useRef, useState } from "react";
import { positionHint } from "./floating.js";
import s from "./help.module.css";
import { IconHelp, IconWarning } from "./icons.js";
import { useOutsideDismiss } from "./use-outside-dismiss.js";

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
    return positionHint(anchor, node, "warning", () => set(null), mode === "pinned");
  }, [warning, mode]);

  useOutsideDismiss(Boolean(mode), [root], () => set(null), { captureEscape: true });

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
