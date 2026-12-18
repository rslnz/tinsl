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
  selectedIndex,
} from "./widget-storage.js";

const defaultSize = { width: 1920, height: 1080 };

export function widgetSize(doc: LocalWidget["history"]["last"]): Video {
  if (!doc?.layout) return defaultSize;
  const { layout, project } = doc;

  const items = project.items.map((item) => onLine(item, layout.size));
  return standaloneFrame(layout.size, items, project.styles, layout.crop, layout.auto);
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

export function useWidgets(onEmpty: () => boolean, onEdit: () => void, enabled = true) {
  const [list, setList] = useState(() => (enabled ? initialWidgets() : []));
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

    onEdit();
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
    onEdit();
    setList((entries) => entries.map((entry) => (entry === active ? { ...entry, name } : entry)));
  }

  function install(entries: LocalWidget[], selected: number) {
    onEdit();
    open(undefined);
    setList(entries);
    setIndex(selected);
  }

  return {
    list,
    current: active,
    name: active?.name ?? "",
    select,
    add,
    remove,
    rename,
    install,
    operation,
    open,
  };
}

export type Widgets = ReturnType<typeof useWidgets>;
