import { DECORATION_VERSION, versioned } from "../decoration-format.js";
import { type Placement, type Project, sides } from "./scene.js";

function migratePlacement(item: Placement & { contain?: boolean }): Placement {
  if (!("contain" in item)) return item;

  const { contain, ...next } = item;
  if (!contain) return next;

  // Keep Inside clamped negative insets without changing the stored values.
  next.offset = Math.max(0, next.offset);
  if (next.insets) {
    const insets = { ...next.insets };
    for (const side of sides) {
      if ((insets[side] ?? 0) < 0) insets[side] = 0;
    }

    next.insets = insets;
  }

  return next;
}

export function migrateProject(project: Project): Project {
  if (project.schemaVersion === DECORATION_VERSION) return project;

  const next = versioned(project);
  next.items = project.items.map(migratePlacement);
  return next;
}
