import { createLiveWidgetKey, exportLiveWidgetKey } from "../../live/crypto.js";
import { isRecord } from "../../shared/index.js";
import { widgetPath } from "../../shared/routes.js";

export interface Binding {
  id: string;
  key: string;
  revision: number;
  inputName?: string;
}

type Bindings = Record<string, Binding>;

const STORAGE_KEY = "tinsl-obs-bindings-v2";

function readStorage(key: string): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return isRecord(saved) ? saved : {};
  } catch {
    return {};
  }
}

function parseBindings(raw: unknown): Bindings {
  if (!isRecord(raw)) return {};

  const entries = Object.entries(raw).flatMap(([widgetId, value]): [string, Binding][] => {
    if (!isRecord(value) || typeof value.id !== "string" || !value.id) return [];
    if (typeof value.key !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value.key)) return [];

    const { revision } = value;
    if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) return [];

    const inputName = typeof value.inputName === "string" ? value.inputName : undefined;
    return [[widgetId, { id: value.id, key: value.key, revision, inputName }]];
  });

  return Object.fromEntries(entries);
}

export function loadBindings(address: string): Bindings {
  return parseBindings(readStorage(STORAGE_KEY)[address]);
}

export function saveBinding(address: string, widgetId: string, binding: Binding | null): void {
  const saved = readStorage(STORAGE_KEY);
  const bindings = parseBindings(saved[address]);

  if (binding) {
    const previous = bindings[widgetId];
    bindings[widgetId] =
      previous?.id === binding.id
        ? { ...binding, revision: Math.max(binding.revision, previous.revision) }
        : binding;
  } else {
    delete bindings[widgetId];
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, [address]: bindings }));
  } catch {
    // Ignore storage quota or privacy restrictions.
  }
}

export async function createBinding(): Promise<Binding> {
  const key = await exportLiveWidgetKey(await createLiveWidgetKey());
  return { id: crypto.randomUUID(), key, revision: 0 };
}

export function widgetUrl(binding: Binding): string {
  return `${location.origin}${widgetPath()}#live=${binding.id}&key=${binding.key}`;
}
