import { useCallback, useRef, useState } from "react";
import type { Video } from "../../../shared/geometry/obs-geometry.js";
import type { Project } from "../../../shared/scene/scene.js";
import { onLine } from "../../../shared/widget/layout.js";
import { standaloneFrame } from "../../../shared/widget/standalone-frame.js";
import {
  createWidget,
  deleteWidget,
  duplicateWidget,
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

function useWidgetList(enabled: boolean, notify: (message: string) => void) {
  const [list, setList] = useState(() => {
    if (!enabled) return [];
    const saved = loadWidgets();
    if (!saved.length) saved.push(createWidget("Widget 1", defaultSize));
    return saved;
  });

  const onConflict = useCallback(
    (copy: LocalWidget, original?: LocalWidget) => {
      setList((widgets) => {
        const next = widgets.map((entry) => (entry.id === copy.id ? copy : entry));
        if (original) next.push(original);
        return next;
      });
      notify("Widget changed in another tab. Saved your changes as a copy.");
    },
    [notify],
  );

  return { list, onConflict, setList };
}

function nextWidgetName(list: LocalWidget[], next: { current: number }, base?: string) {
  while (list.some((entry) => entry.name === `Widget ${next.current}`)) next.current++;
  const start = base ?? `Widget ${next.current++}`;
  let name = start;
  let suffix = 2;
  while (list.some((entry) => entry.name === name)) name = `${start} ${suffix++}`;
  return name;
}

export function useWidgets(
  onEmpty: () => boolean,
  onEdit: () => void,
  notify: (message: string) => void,
  enabled = true,
) {
  const { list, setList, onConflict } = useWidgetList(enabled, notify);
  const [index, setIndex] = useState(() => selectedIndex(list));
  const [operation, open] = useState<"rename" | "delete">();
  const next = useRef(1);
  const active = list[index];
  const latest = useRef({ list, index });
  latest.current = { list, index };

  function select(index: number, entries = list) {
    setIndex(index);
    rememberSelection(entries[index]);
  }

  function append(entry?: LocalWidget) {
    if (!entry) return;
    const entries = [...list, entry];
    setList(entries);
    select(list.length, entries);
  }

  function duplicate(entry: LocalWidget) {
    append(duplicateWidget(entry, nextWidgetName(list, next, entry.name)));
  }

  function add(copy?: { name: string; size: Video; project: Project }) {
    const name = nextWidgetName(list, next, copy?.name);
    const size = copy?.size ?? active?.history.last?.layout?.size ?? defaultSize;
    append(createWidget(name, size, copy?.project));
  }

  async function remove(): Promise<boolean | "changed"> {
    if (!active) return false;
    if (!(await deleteWidget(active))) return "changed";
    onEdit();
    open(undefined);
    const current = latest.current;
    const selected = current.list[current.index];
    const remaining = current.list.filter((entry) => entry.id !== active.id);

    if (!remaining.length && !onEmpty()) {
      const fresh = [createWidget("Widget 1", defaultSize)];
      next.current = 2;
      setList(fresh);
      select(0, fresh);
      return true;
    }

    const nextIndex = afterDelete(remaining, selected, current.index);
    setList(remaining);
    select(nextIndex, remaining);

    return true;
  }

  function rename(name: string) {
    onEdit();
    setList(list.map((entry) => (entry === active ? { ...entry, name } : entry)));
  }

  function install(entries: LocalWidget[], selected: number, manual = true) {
    if (manual) onEdit();
    open(undefined);
    setList(entries);
    setIndex(selected);
  }

  return {
    list,
    onConflict,
    current: active,
    name: active?.name ?? "",
    select,
    add,
    duplicate,
    remove,
    rename,
    install,
    operation,
    open,
  };
}

export type Widgets = ReturnType<typeof useWidgets>;

function afterDelete(remaining: LocalWidget[], selected: LocalWidget | undefined, index: number) {
  const kept = remaining.findIndex((entry) => entry.id === selected?.id);
  return kept >= 0 ? kept : Math.max(0, Math.min(index, remaining.length - 1));
}
