import { isRecord } from "@tinsl/shared";
import { createLiveWidgetKey, exportLiveWidgetKey } from "../../live/crypto.js";

export interface Binding {
  id: string;
  key: string;
  revision: number;
}

const STORAGE_KEY = "tinsl-obs-bindings";

export function loadBindings(): Record<string, Binding> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (!isRecord(saved)) return {};

    const bindings: Record<string, Binding> = {};
    for (const [type, value] of Object.entries(saved)) {
      if (!isRecord(value)) continue;
      if (typeof value.id !== "string" || !value.id) continue;
      if (typeof value.key !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value.key)) continue;
      if (
        typeof value.revision !== "number" ||
        !Number.isSafeInteger(value.revision) ||
        value.revision < 0
      )
        continue;
      bindings[type] = { id: value.id, key: value.key, revision: value.revision };
    }
    return bindings;
  } catch {
    return {};
  }
}

export function saveBindings(bindings: Record<string, Binding>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
}

export async function createBinding(): Promise<Binding> {
  const key = await exportLiveWidgetKey(await createLiveWidgetKey());
  return { id: crypto.randomUUID(), key, revision: 0 };
}

export function widgetUrl(binding: Binding): string {
  return `${location.origin}/w#live=${binding.id}&key=${binding.key}`;
}
