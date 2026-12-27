import { useEffect, useRef, useState } from "react";

export function useCopy(value: string | null, durationMs = 1500) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  const copied = Boolean(value && copiedValue === value);

  async function copy(onSuccess?: () => void, onError?: () => void) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (!mounted.current) return;

      setCopiedValue(value);
      onSuccess?.();

      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        if (mounted.current) setCopiedValue(null);
      }, durationMs);
    } catch {
      if (mounted.current) onError?.();
    }
  }

  return { copied, copy };
}
