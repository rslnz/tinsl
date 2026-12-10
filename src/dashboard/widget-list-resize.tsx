import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import {
  MAX_WIDGET_LIST_HEIGHT,
  MIN_WIDGET_LIST_HEIGHT,
  saveWidgetListHeight,
} from "./state/ui-prefs.js";
import styles from "./widget-list.module.css";

interface ResizeProps {
  height?: number;
  measureHeight: () => number;
  onResize: (height: number) => void;
}

function clampedHeight(height: number): number {
  return Math.max(MIN_WIDGET_LIST_HEIGHT, Math.min(MAX_WIDGET_LIST_HEIGHT, Math.round(height)));
}

export function WidgetListResize({ height, measureHeight, onResize }: ResizeProps) {
  const drag = useRef<{ pointerId: number; startY: number; startHeight: number; height: number }>(
    null,
  );

  function start(event: PointerEvent<HTMLHRElement>) {
    if (event.button !== 0 || drag.current) return;

    const startHeight = measureHeight();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight,
      height: startHeight,
    };
  }

  function move(event: PointerEvent<HTMLHRElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;

    current.height = clampedHeight(current.startHeight + event.clientY - current.startY);
    onResize(current.height);
  }

  function finish(event: PointerEvent<HTMLHRElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;

    drag.current = null;
    if (current.height !== current.startHeight) saveWidgetListHeight(current.height);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLHRElement>) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;

    event.preventDefault();
    event.stopPropagation();
    const next = clampedHeight(measureHeight() + (event.key === "ArrowUp" ? -16 : 16));
    onResize(next);
    saveWidgetListHeight(next);
  }

  return (
    <hr
      className={styles.resizeHandle}
      aria-label="Resize widget list"
      aria-controls="widget-list"
      aria-valuemin={MIN_WIDGET_LIST_HEIGHT}
      aria-valuemax={MAX_WIDGET_LIST_HEIGHT}
      aria-valuenow={height ?? 208}
      aria-valuetext={height === undefined ? "Automatic height" : undefined}
      tabIndex={0}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onKeyDown={resizeWithKeyboard}
    />
  );
}
