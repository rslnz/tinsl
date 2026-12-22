import {
  createContext,
  useContext,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { isRecord } from "../../shared/widget/schema.js";

const storageKey = "tinsl-navigation-v1";
const prefix = "screen:";

export function readNavigation(raw: string | null, scope: string): Map<string, string> {
  const fields = new Map<string, string>();
  if (!raw) return fields;

  try {
    const saved: unknown = JSON.parse(raw);
    if (!isRecord(saved) || saved.scope !== scope || !isRecord(saved.fields)) return fields;
    // Limit layout passes if a damaged snapshot contains an implausibly deep path.
    if (Object.keys(saved.fields).filter((key) => key.startsWith(prefix)).length > 12)
      return fields;
    for (const [key, value] of Object.entries(saved.fields)) {
      if (typeof value === "string") fields.set(key, value);
    }
  } catch {
    // A broken navigation snapshot shouldn't prevent opening a project.
  }

  return fields;
}

function load(scope: string) {
  try {
    const [navigation] = performance.getEntriesByType("navigation");
    if (navigation instanceof PerformanceNavigationTiming && navigation.type === "reload")
      return readNavigation(sessionStorage.getItem(storageKey), scope);
  } catch {
    // Storage can be unavailable in embedded browsers.
  }

  return new Map<string, string>();
}

type Field = string | (() => string);

interface Navigation {
  initial?: Map<string, string>;
  current: Map<string, Field>;
  next?: string;
}

export const NavigationContext = createContext<Navigation | null>(null);

function screenKeys(fields: ReadonlyMap<string, unknown>) {
  return Array.from(fields.keys()).filter((key) => key.startsWith(prefix));
}

function scrollAreas() {
  return document.querySelectorAll<HTMLElement>("main [data-view-scroll]");
}

function useSnapshot(scope: string, initial: Map<string, string>, current: Map<string, Field>) {
  const save = useEffectEvent(() => {
    try {
      const fields: Record<string, string> = {};
      for (const [key, value] of current)
        fields[key] = typeof value === "function" ? value() : value;
      for (const area of scrollAreas()) {
        if (area.scrollTop) fields[`scroll:${area.dataset.viewScroll}`] = String(area.scrollTop);
      }

      sessionStorage.setItem(storageKey, JSON.stringify({ scope, fields }));
    } catch {
      // Reload will fall back to the normal start screen.
    }
  });

  useLayoutEffect(() => {
    // A temporary widget may mount before the OBS connection resumes.
    if (initial.size) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // The view is still usable in memory.
      }
    }

    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [initial]);
}

export function useNavigation(scope: string): Navigation {
  const [initial] = useState(() => load(scope));
  const [current] = useState(() => new Map<string, Field>());
  const [screens] = useState(() => screenKeys(initial));
  const [step, advance] = useState(-1);
  useSnapshot(scope, initial, current);

  // Restore the sidebar first, then mount each screen in the order it was opened.
  // The final render lets the last screen restore its own controls.
  const restoring = initial.size > 0 && step <= screens.length;
  useLayoutEffect(() => {
    if (restoring) advance(step + 1);
  }, [restoring, step]);

  useLayoutEffect(() => {
    if (!initial.size) return;
    const frame = requestAnimationFrame(() => {
      if (screenKeys(current).at(-1) !== screens.at(-1)) return;
      for (const area of scrollAreas()) {
        const offset = Number(initial.get(`scroll:${area.dataset.viewScroll}`));
        if (area.clientHeight && Number.isFinite(offset) && offset > 0) area.scrollTop = offset;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [initial, current, screens]);

  return useMemo(
    () => ({ initial: restoring ? initial : undefined, current, next: screens[step] }),
    [initial, current, restoring, screens, step],
  );
}

export function useNavigationField(
  key: string,
  value: Field | undefined,
  restore?: (saved: string) => void,
  owner?: Navigation,
) {
  const inherited = useContext(NavigationContext);
  const { initial, current, next } = owner ?? inherited ?? {};
  const resume = useEffectEvent((saved: string) => restore?.(saved));
  const saved = key.startsWith(prefix) && next !== key ? undefined : initial?.get(key);

  useLayoutEffect(() => {
    if (saved !== undefined) resume(saved);
  }, [saved]);

  useLayoutEffect(() => {
    if (!current || value === undefined) return;
    current.set(key, value);
    return () => {
      current.delete(key);
    };
  }, [key, value, current]);
}

export function useScreenNavigation(key: string, open: boolean, show: () => void) {
  useNavigationField(prefix + key, open ? "open" : undefined, show);
}
