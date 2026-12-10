import { createLiveWidgetKey, exportLiveWidgetKey } from "../../live/crypto.js";
import { isRecord } from "../../shared/index.js";

export interface Binding {
  id: string;
  key: string;
  revision: number;
  inputName?: string;
}

type Bindings = Record<string, Binding>;

const STORAGE_KEY = "tinsl-obs-bindings-v2";
const LEGACY_KEY = "tinsl-obs-bindings";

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

export function loadLegacyBindings(): Bindings {
  return parseBindings(readStorage(LEGACY_KEY));
}

export function loadSavedBinding(address: string, widgetId: string): Binding | undefined {
  const normalized = URL.canParse(address) ? new URL(address).href : address;
  const saved = loadBindings(normalized);
  if (Object.hasOwn(saved, widgetId)) return saved[widgetId];

  const legacy = loadLegacyBindings();
  return Object.hasOwn(legacy, widgetId) ? legacy[widgetId] : undefined;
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

  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, [address]: bindings }));
}

export function claimLegacy(widgetId: string): void {
  const saved = loadLegacyBindings();
  delete saved[widgetId];
  localStorage.setItem(LEGACY_KEY, JSON.stringify(saved));
}

export function nextRevision(address: string, widgetId: string, id: string): Binding | null {
  const current = loadBindings(address)[widgetId];
  if (current?.id !== id) return null;

  const next = { ...current, revision: current.revision + 1 };
  saveBinding(address, widgetId, next);
  return next;
}

export async function createBinding(): Promise<Binding> {
  const key = await exportLiveWidgetKey(await createLiveWidgetKey());
  return { id: crypto.randomUUID(), key, revision: 0 };
}

export function widgetUrl(binding: Binding): string {
  return `${location.origin}/w#live=${binding.id}&key=${binding.key}`;
}
