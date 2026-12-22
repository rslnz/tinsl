import { type ReactNode, useEffect, useRef } from "react";
import { removeCutoutVertices } from "../../shared/geometry/cutouts.js";
import { Warning } from "../ui/warning.js";
import { completeCutout, cutoutEditor } from "./cutout-editor.js";
import type { CornersControl } from "./inspector/corner-tools.js";
import j from "./journey.module.css";
import type { Session } from "./session.js";
import type { Studio } from "./use-studio.js";

export function canUseShortcut(e: KeyboardEvent, scope: "canvas" | "history" = "canvas"): boolean {
  if (e.defaultPrevented || e.isComposing) return false;
  if (e.target instanceof Element && e.target.closest("input,select,textarea,[contenteditable]"))
    return false;

  if (document.querySelector('dialog[open],[role="dialog"],[role="menu"]')) return false;
  const menu =
    scope === "history" ? "[data-popover-menu]:not([data-screen] *)" : "[data-popover-menu]";
  return !document.querySelector(menu);
}

function cutoutKey(studio: Studio, e: KeyboardEvent) {
  const focus = studio.cutout;
  if (!focus) return;
  if (e.key === "Escape") {
    e.preventDefault();
    studio.setPreviewRotation(undefined);
    studio.showCutout(focus.vertices ? { ...focus, vertices: undefined } : null);
    return;
  }

  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Enter" && focus.draft) {
    if (e.target instanceof Element && e.target.closest('button, a, [role="button"]')) return;
    e.preventDefault();
    completeCutout(studio);
    return;
  }

  if (!["Backspace", "Delete"].includes(e.key)) return;
  e.preventDefault();
  deleteCutoutPoints(studio);
}

function deleteCutoutPoints(studio: Studio) {
  const focus = studio.cutout;
  if (!focus) return;
  if (focus.draft) {
    studio.showCutout({ ...focus, draft: focus.draft.slice(0, -1) });
    return;
  }

  const model = cutoutEditor(studio);
  if (!model || !focus.vertices?.length) return;
  const result = removeCutoutVertices(model.world, focus.vertices);
  if (!result) return;
  model.save(model.convert(result.cut));
  studio.showCutout({ ...focus, vertices: [result.index] });
}

export function useDeleteKey(studio: Studio, corners: CornersControl) {
  const latest = useRef<(e: KeyboardEvent) => void>(undefined);
  latest.current = (e: KeyboardEvent) => {
    if (!canUseShortcut(e)) return;
    if (studio.cutout?.editing) return cutoutKey(studio, e);
    if (!["Backspace", "Delete"].includes(e.key)) return;
    if (!studio.item || e.metaKey || e.ctrlKey || e.altKey) return;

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

export function Notices({ session, children }: { session: Session; children: ReactNode }) {
  const { notice, warning, warn, syncWarning, warnSync } = session;
  return (
    <div className={j.notices}>
      {syncWarning && <Warning dismiss={() => warnSync("")}>{syncWarning}</Warning>}
      {warning && <Warning dismiss={() => warn("")}>{warning}</Warning>}
      {notice && (
        <div className={j.toast} role="status">
          {notice}
        </div>
      )}
      {children}
    </div>
  );
}
