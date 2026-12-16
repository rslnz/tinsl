import { useRef, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { Project } from "../../../shared/scene/scene.js";
import { onLine, standaloneFrame } from "../../../shared/widget/standalone-frame.js";
import { write } from "./storage.js";
import {
  createWidget,
  type LocalWidget,
  loadWidgets,
  rememberSelection,
  restoreWidget,
  type SavedWidget,
  selectedIndex,
} from "./widget-storage.js";

const defaultSize = { width: 1920, height: 1080 };

export function widgetSize(doc: LocalWidget["history"]["last"]): Video {
  if (!doc?.layout) return defaultSize;
  const { layout, project } = doc;

  const items = project.items.map((item) => onLine(item, layout.size));
  return standaloneFrame(layout.size, items, project.styles, layout.crop, layout.auto);
}

async function replaceStoredWidgets(oldIds: string[], saved: SavedWidget[]) {
  const restored = saved.map(restoreWidget);
  await Promise.all(oldIds.map((id) => write(id, null)));
  await Promise.all(
    restored.map((entry) =>
      write(entry.id, { name: entry.name, created: entry.created, document: entry.history.last }),
    ),
  );

  return restored;
}

function initialWidgets() {
  const loaded = loadWidgets();
  return loaded.length ? loaded : [createWidget("Widget 1", defaultSize)];
}

function nextWidgetName(list: LocalWidget[], next: { current: number }, base?: string) {
  while (list.some((entry) => entry.name === `Widget ${next.current}`)) next.current++;
  const start = base ?? `Widget ${next.current++}`;
  let name = start;
  let suffix = 2;
  while (list.some((entry) => entry.name === name)) name = `${start} ${suffix++}`;
  return name;
}

export function useWidgets(onEmpty: () => boolean) {
  const [list, setList] = useState(initialWidgets);
  const [index, setIndex] = useState(() => selectedIndex(list));
  const [operation, open] = useState<"rename" | "delete">();
  const next = useRef(1);
  const removing = useRef(false);
  const active = list[index];

  function select(index: number, entries = list) {
    setIndex(index);
    rememberSelection(entries[index]);
  }

  function add(copy?: { name: string; size: Video; project: Project }) {
    const name = nextWidgetName(list, next, copy?.name);
    const size = copy?.size ?? active?.history.last?.layout?.size ?? defaultSize;
    const entries = [...list, createWidget(name, size, copy?.project)];

    setList(entries);
    select(list.length, entries);
  }

  async function remove() {
    if (!active || removing.current) return false;
    const targetId = active.id;
    removing.current = true;

    try {
      if (!(await write(targetId, null))) return false;
    } finally {
      removing.current = false;
    }

    open(undefined);
    const i = list.findIndex((entry) => entry.id === targetId);
    const remaining = list.filter((entry) => entry.id !== targetId);

    if (!remaining.length && !onEmpty()) {
      const fresh = [createWidget("Widget 1", defaultSize)];
      next.current = 2;
      setList(fresh);
      select(0, fresh);
      return true;
    }

    const nextIndex = Math.max(0, Math.min(i, remaining.length - 1));
    setList(remaining);
    setIndex(nextIndex);
    rememberSelection(remaining[nextIndex]);

    return true;
  }

  function rename(name: string) {
    setList((entries) => entries.map((entry) => (entry === active ? { ...entry, name } : entry)));
  }

  async function replaceAll(saved: SavedWidget[]) {
    const restored = await replaceStoredWidgets(
      list.map((entry) => entry.id),
      saved,
    );
    const nextList = restored.length ? restored : [createWidget("Widget 1", defaultSize)];
    setList(nextList);
    select(0, nextList);
  }

  return {
    list,
    current: active,
    name: active?.name ?? "",
    select,
    add,
    remove,
    rename,
    replaceAll,
    operation,
    open,
  };
}

export type Widgets = ReturnType<typeof useWidgets>;
