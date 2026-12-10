import type { WidgetConfig } from "@tinsl/shared";
import { useEffect, useRef, useState } from "react";

export function useThrottledWidget(widget: WidgetConfig): WidgetConfig {
  const [current, setCurrent] = useState(widget);
  const latest = useRef(widget);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    latest.current = widget;
    if (timer.current !== null) return;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setCurrent(latest.current);
    }, 50);
  }, [widget]);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  return current;
}
