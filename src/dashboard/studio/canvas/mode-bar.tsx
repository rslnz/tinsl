import {
  isItemHidden,
  needsArea,
  type Placement,
  type Style,
  supportsZones,
} from "../../../shared/scene/scene.js";
import { isPointEditing, selectContour, selectZones } from "../../frame-selection.js";
import { IconCutout, IconSegments, IconSmoothCurve } from "../../ui/icons.js";
import type { Studio } from "../use-studio.js";
import s from "./mode-bar.module.css";

type CanvasMode = "points" | "segments" | "cutouts";

const MODE_KEYS: Record<string, CanvasMode> = {
  KeyC: "points",
  KeyS: "segments",
  KeyM: "cutouts",
};

const MODE_META: Record<
  CanvasMode,
  { label: string; title: string; Icon: typeof IconSmoothCurve }
> = {
  points: { label: "Points", title: "Edit points (C)", Icon: IconSmoothCurve },
  segments: { label: "Segments", title: "Edit segments (S)", Icon: IconSegments },
  cutouts: { label: "Cutouts", title: "Edit cutouts (M)", Icon: IconCutout },
};

export function modeForKey(code: string): CanvasMode | undefined {
  return MODE_KEYS[code];
}

function isEditingCutout(studio: Studio, item: Placement) {
  return Boolean(studio.cutout?.owner === item.id && studio.cutout.editing && !studio.cutout.draft);
}

function isModeActive(studio: Studio, item: Placement, mode: CanvasMode): boolean {
  if (isEditingCutout(studio, item)) {
    if (mode === "cutouts") return true;
    return mode === "points" && Boolean(studio.cutout?.vertices);
  }

  if (mode === "cutouts") return Boolean(studio.cutout?.owner === item.id && studio.cutout.editing);
  if (mode === "segments") return studio.selection?.edit === "zones";
  return isPointEditing(studio.selection);
}

function toggleCutoutMode(studio: Studio, item: Placement, mode: CanvasMode) {
  const focus = studio.cutout;
  if (!focus || !isEditingCutout(studio, item)) return false;
  if (mode === "points") {
    studio.showCutout({ ...focus, vertices: focus.vertices ? undefined : [0] });
    return true;
  }

  if (mode === "cutouts") {
    studio.showCutout(null);
    return true;
  }

  return false;
}

export function toggleMode(studio: Studio, item: Placement, style: Style, mode: CanvasMode) {
  if (toggleCutoutMode(studio, item, mode)) return;

  const active = isModeActive(studio, item, mode);
  if (mode === "cutouts") {
    if (active) return studio.showCutout(null);

    studio.select(null);
    const existing = item.cutouts?.[0];
    studio.showCutout(
      existing
        ? { id: existing.id, owner: item.id, editing: true }
        : { id: "", owner: item.id, editing: true, draft: [] },
    );
    return;
  }

  if (studio.cutout) studio.showCutout(null);
  if (active) studio.select(null);
  else if (mode === "points") studio.select(selectContour(item.id, [0]));
  else studio.select(selectZones(item.id, style.dividers?.cuts.length ? [0] : []));
}

export function availableModes(studio: Studio, item: Placement, style: Style): CanvasMode[] {
  const editingCutout = isEditingCutout(studio, item);
  const modes: CanvasMode[] = [];
  if (editingCutout || item.points?.length) modes.push("points");
  if (!editingCutout && !item.pointShape && supportsZones(style)) modes.push("segments");
  if (needsArea(style.kind)) modes.push("cutouts");
  return modes;
}

export function CanvasModeBar({ studio }: { studio: Studio }) {
  const { item, style } = studio;
  if (!item || !style || isItemHidden(item, studio.project)) return null;

  const modes = availableModes(studio, item, style);
  if (!modes.length) return null;

  return (
    <fieldset
      className={s.bar}
      aria-label="Canvas mode"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {modes.map((mode) => {
        const { label, title, Icon } = MODE_META[mode];
        return (
          <button
            key={mode}
            type="button"
            className={s.option}
            aria-label={label}
            aria-pressed={isModeActive(studio, item, mode)}
            title={title}
            onClick={() => toggleMode(studio, item, style, mode)}
          >
            <Icon size={15} />
          </button>
        );
      })}
    </fieldset>
  );
}
