import { createLiveWidgetKey, exportLiveWidgetKey } from "../../live/crypto.js";
import { isRecord } from "../../shared/index.js";
import { isWidgetPathname, widgetOrigin, widgetPath } from "../../shared/routes.js";
import { read, storedKeys, updateRange } from "../studio/persistence/storage.js";

export interface Binding {
  id: string;
  key: string;
  revision: number;
  inputName?: string;
  pending?: boolean;
}

function bindingPrefix(address: string) {
  return `obs-binding:${JSON.stringify(address)}:`;
}

function isBinding(value: unknown): value is Binding {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    !!value.id &&
    typeof value.key === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(value.key) &&
    typeof value.revision === "number" &&
    Number.isSafeInteger(value.revision) &&
    value.revision >= 0 &&
    (value.inputName === undefined || typeof value.inputName === "string") &&
    (value.pending === undefined || typeof value.pending === "boolean")
  );
}

export function loadBindings(address: string, prefix = ""): Record<string, Binding> {
  const base = bindingPrefix(address);
  const entries = storedKeys(base + prefix).flatMap((key) => {
    const value = read(key);
    return isBinding(value) ? [[key.slice(base.length), { ...value }]] : [];
  });
  return Object.fromEntries(entries);
}

export async function bindingAt(address: string, id: string) {
  const key = bindingPrefix(address) + id;
  await updateRange(key, key);
  const value = read(key);
  return isBinding(value) ? { ...value } : undefined;
}

export function refreshBindings(address: string, prefix = "") {
  const start = bindingPrefix(address) + prefix;
  return updateRange(start, `${start}\uffff`);
}

class RevisionConflict extends Error {}

export async function saveBinding(
  address: string,
  widgetId: string,
  binding: Binding | null,
  prefix?: string,
) {
  const key = bindingPrefix(address) + widgetId;
  const start = prefix ? bindingPrefix(address) + prefix : key;
  try {
    await updateRange(start, prefix ? `${start}\uffff` : key, (rows) => {
      const changes = new Map<string, Binding | null>();
      for (const [id, previous] of rows) {
        if (!binding || !isBinding(previous) || previous.id !== binding.id) continue;
        if (previous.revision > binding.revision)
          throw new RevisionConflict("OBS source changed. Refresh scenes first.");
        if (id !== key) changes.set(id, null);
      }

      changes.set(key, binding && { ...binding });
      return changes;
    });
  } catch (error) {
    if (error instanceof RevisionConflict) throw error;
    throw new Error("Couldn’t save OBS source settings. Check local browser storage.", {
      cause: error,
    });
  }
}

export async function createBinding(): Promise<Binding> {
  const key = await exportLiveWidgetKey(await createLiveWidgetKey());
  return { id: crypto.randomUUID(), key, revision: 0 };
}

export function widgetUrl(binding: Binding): string {
  return `${widgetOrigin()}${widgetPath()}#live=${binding.id}&key=${binding.key}`;
}

export function parseLiveUrl(raw: string): { id: string; key: string } | undefined {
  if (!URL.canParse(raw)) return;

  const url = new URL(raw);
  if (url.origin !== widgetOrigin() || !isWidgetPathname(url.pathname)) return;

  const params = new URLSearchParams(url.hash.slice(1));
  const id = params.get("live");
  const key = params.get("key") ?? "";
  if (!id || !/^[A-Za-z0-9_-]{43}$/.test(key)) return;

  return { id, key };
}
