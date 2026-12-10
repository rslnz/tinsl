import type { EditorWidget } from "../../shared/index.js";
import {
  type Binding,
  claimLegacy,
  loadBindings,
  loadLegacyBindings,
  saveBinding,
  widgetUrl,
} from "./obs-bindings.js";
import { type BrowserInput, DuplicateInputsError, findInput } from "./obs-sources.js";

export interface ResolvedBinding {
  binding: Binding;
  inputName?: string;
  duplicates?: string[];
  legacy?: boolean;
}

export function resolveBindings(
  address: string,
  widgets: EditorWidget[],
  inputs: BrowserInput[],
): Map<string, ResolvedBinding> {
  const saved = loadBindings(address);
  const pending = loadLegacyBindings();
  const result = new Map<string, ResolvedBinding>();

  for (const { id } of widgets) {
    const binding = saved[id] ?? pending[id];
    if (!binding) continue;

    const legacy = !saved[id];
    try {
      const inputName = findInput(inputs, widgetUrl(binding), binding.inputName) ?? undefined;
      if (legacy && inputName) {
        const migrated = { ...binding, inputName };
        saveBinding(address, id, migrated);
        claimLegacy(id);
        result.set(id, { binding: migrated, inputName });
        continue;
      }

      result.set(id, { binding, inputName, legacy: legacy && !inputName });
    } catch (cause) {
      if (!(cause instanceof DuplicateInputsError)) throw cause;
      result.set(id, { binding, duplicates: cause.inputs, legacy });
    }
  }

  return result;
}
