import { type ReactNode, useEffect, useEffectEvent } from "react";
import { isItemHidden, supportsZones } from "../../shared/scene/scene.js";
import { isPointEditing } from "../frame-selection.js";
import { NavigationContext } from "../state/navigation.js";
import { EditContext } from "../ui/use-edit-drag.js";
import { Warning } from "../ui/warning.js";
import { zoneEditor } from "./canvas/zone-editor.js";
import { completeCutout, cutoutEditor } from "./cutout-editor.js";
import type { CornersControl } from "./inspector/corner-tools.js";
import j from "./journey.module.css";
import type { Session } from "./session.js";
import type { Studio } from "./use-studio.js";

export function EditorScope({
  studio: { navigation, history },
  children,
}: {
  studio: Pick<Studio, "navigation" | "history">;
  children: ReactNode;
}) {
  return (
    <NavigationContext.Provider value={navigation}>
      <EditContext.Provider value={history}>{children}</EditContext.Provider>
    </NavigationContext.Provider>
  );
}

export function canUseShortcut(e: KeyboardEvent, scope: "canvas" | "history" = "canvas"): boolean {
  if (e.defaultPrevented || e.isComposing) return false;
  if (
    e.target instanceof Element &&
    e.target.closest(
      'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]),select,textarea,[contenteditable]',
    )
  )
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
  model.editor.removeVertices(focus.vertices);
}

function deleteSelectedZone(studio: Studio, e: KeyboardEvent): boolean {
  if (studio.selection?.edit !== "zones") return false;
  e.preventDefault();
  if (!studio.item || !supportsZones(studio.style) || isItemHidden(studio.item, studio.project))
    return true;

  const zones = zoneEditor(studio, studio.item, studio.style);
  if (zones.selected.length === 1 && zones.selected[0] !== undefined) {
    zones.removeZone(zones.selected[0]);
  }

  return true;
}

function deleteSelectedCorner(studio: Studio, corners: CornersControl, e: KeyboardEvent): boolean {
  if (!isPointEditing(studio.selection)) return false;
  e.preventDefault();
  if (studio.item && isItemHidden(studio.item, studio.project)) return true;
  const index = corners.chosen[0];
  if (index !== undefined && corners.canRemove) {
    corners.remove(index);
  }

  return true;
}

function handleDeleteKey(studio: Studio, corners: CornersControl, e: KeyboardEvent) {
  if (!canUseShortcut(e)) return;
  if (studio.cutout?.editing) {
    const itemHidden = Boolean(studio.item && isItemHidden(studio.item, studio.project));
    if (e.key === "Escape" || !itemHidden) cutoutKey(studio, e);
    return;
  }

  if (!["Backspace", "Delete"].includes(e.key)) return;
  if (!studio.item || e.metaKey || e.ctrlKey || e.altKey) return;

  if (deleteSelectedCorner(studio, corners, e) || deleteSelectedZone(studio, e)) return;

  e.preventDefault();
  studio.remove(studio.item);
}

export function useDeleteKey(studio: Studio, corners: CornersControl) {
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => handleDeleteKey(studio, corners, e));

  useEffect(() => {
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
}

export function Notices({ alerts, children }: { alerts: Session["alerts"]; children: ReactNode }) {
  const { notice, warning, warn, syncWarning, warnSync } = alerts;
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
