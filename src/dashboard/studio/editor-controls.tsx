import { type ReactNode, useEffect, useRef } from "react";
import type { CornersControl } from "./inspector/corner-tools.js";
import j from "./journey.module.css";
import type { Studio } from "./use-studio.js";

function isDeleteShortcut(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.key !== "Backspace" && e.key !== "Delete") return false;
  if (document.querySelector('dialog[open],[role="dialog"],[role="menu"]')) return false;
  if (e.target instanceof Element && e.target.closest("input,select,textarea,[contenteditable]"))
    return false;

  return true;
}

export function useDeleteKey(studio: Studio, corners: CornersControl) {
  const latest = useRef<(e: KeyboardEvent) => void>(undefined);
  latest.current = (e: KeyboardEvent) => {
    if (!studio.item || !isDeleteShortcut(e)) return;

    if (studio.selection?.edit === "contour") {
      const index = corners.chosen[0];
      if (index !== undefined && corners.canRemove) {
        e.preventDefault();
        corners.remove(index);
      }

      return;
    }

    e.preventDefault();
    studio.remove(studio.item);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => latest.current?.(e);
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
}

export function Notices({ notice, children }: { notice: string; children: ReactNode }) {
  return (
    <div className={j.notices}>
      {notice && (
        <div className={j.toast} role="status">
          {notice}
        </div>
      )}
      {children}
    </div>
  );
}
