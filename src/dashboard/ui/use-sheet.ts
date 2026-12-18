import { createContext, useContext, useSyncExternalStore } from "react";

export const SheetContext = createContext(false);

const query = "(max-width: 619px)";

function subscribe(update: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

function narrow() {
  return window.matchMedia(query).matches;
}

export function useNarrowLayout(): boolean {
  return useSyncExternalStore(subscribe, narrow);
}

export function useSheet(): boolean {
  return useContext(SheetContext);
}
