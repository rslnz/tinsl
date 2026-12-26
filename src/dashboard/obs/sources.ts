import { isRecord } from "../../shared/index.js";
import { normalizeWidgetUrl } from "../../shared/routes.js";
import { type Binding, parseLiveUrl, widgetUrl } from "./bindings.js";
import type { ObsClient } from "./client.js";

export interface BrowserInput {
  name: string;
  url: string;
}

export async function verifyInput(
  client: ObsClient,
  inputName: string,
  binding: Binding,
  message = "OBS source changed. Refresh scenes first.",
): Promise<Record<string, unknown>> {
  const { inputSettings } = await client.request("GetInputSettings", { inputName });
  if (!isRecord(inputSettings) || normalizeWidgetUrl(inputSettings.url) !== widgetUrl(binding))
    throw Error(message);
  return inputSettings;
}

export async function listBrowserInputs(
  client: ObsClient,
  requireComplete = false,
): Promise<BrowserInput[]> {
  const { inputs } = await client.request("GetInputList", { inputKind: "browser_source" });
  if (!Array.isArray(inputs)) throw Error("Unable to read OBS browser inputs.");

  const names = inputs.flatMap((input: unknown) => {
    if (!isRecord(input) || typeof input.inputName !== "string") return [];

    const uuid = typeof input.inputUuid === "string" ? input.inputUuid : undefined;

    return client.inputWasRemoved(input.inputName, uuid) ? [] : [input.inputName];
  });

  return Promise.all(
    names.map(async (name) => {
      try {
        const { inputSettings } = await client.request("GetInputSettings", { inputName: name });
        if (isRecord(inputSettings)) return { name, url: normalizeWidgetUrl(inputSettings.url) };
      } catch {
        // Keep the name of an unreadable input so its binding isn't considered removed.
      }

      // A missing URL after a lost CreateInput response could duplicate the source.
      if (requireComplete)
        throw Error("Couldn’t verify OBS browser inputs. Refresh scenes and retry.");
      return { name, url: "" };
    }),
  );
}

function findInput(inputs: BrowserInput[], url: string): string | null {
  const matches = inputs.filter((input) => input.url === url);

  if (matches.length > 1) throw Error("Multiple OBS sources use the same widget URL.");

  return matches[0]?.name ?? null;
}

export function isLiveInput(input: BrowserInput): boolean {
  return parseLiveUrl(input.url) !== undefined;
}

export async function itemsIn(
  client: ObsClient,
  sceneName: string,
): Promise<Record<string, unknown>[]> {
  const { sceneItems } = await client.request("GetSceneItemList", { sceneName });
  if (!Array.isArray(sceneItems)) throw Error("Unable to read scene items.");

  const indexOf = (row: Record<string, unknown>) =>
    typeof row.sceneItemIndex === "number" && Number.isFinite(row.sceneItemIndex)
      ? row.sceneItemIndex
      : 0;

  return sceneItems.filter(isRecord).sort((a, b) => indexOf(a) - indexOf(b));
}

function availableInputName(client: ObsClient, inputs: BrowserInput[], base: string): string {
  const names = new Set(inputs.map(({ name }) => name));
  let name = base;

  for (let suffix = 2; names.has(name) || client.inputWasRemoved(name); suffix++) {
    name = `${base} (${suffix})`;
  }

  return name;
}

export function sceneNamesInDisplayOrder(scenes: unknown): string[] {
  if (!Array.isArray(scenes)) return [];

  const entries = scenes.flatMap((scene: unknown) => {
    if (!isRecord(scene) || typeof scene.sceneName !== "string") return [];

    const index =
      typeof scene.sceneIndex === "number" && Number.isInteger(scene.sceneIndex)
        ? scene.sceneIndex
        : undefined;

    return [{ name: scene.sceneName, index }];
  });

  // OBS assigns the largest index to the topmost scene in its interface.
  if (entries.every(({ index }) => index !== undefined)) {
    entries.sort((left, right) => (right.index ?? 0) - (left.index ?? 0));
  }

  return entries.map(({ name }) => name);
}

export async function attachSource(
  client: ObsClient,
  binding: Binding,
  name: string,
  sceneName: string,
  width: number,
  height: number,
  enabled = true,
): Promise<{ inputName: string; added: boolean }> {
  const url = widgetUrl(binding);
  const inputs = await listBrowserInputs(client, true);
  const existing = findInput(inputs, url);

  if (existing) {
    const added = !(await itemsIn(client, sceneName)).some((item) => item.sourceName === existing);
    if (added)
      await client.request("CreateSceneItem", {
        sceneName,
        sourceName: existing,
        sceneItemEnabled: enabled,
      });

    return { inputName: existing, added };
  }

  const inputName = availableInputName(client, inputs, `tinsl ${name} ${binding.id.slice(0, 8)}`);

  await client.request("CreateInput", {
    sceneName,
    inputName,
    inputKind: "browser_source",
    inputSettings: { url, width, height, shutdown: false, restart_when_active: false },
    sceneItemEnabled: enabled,
  });

  return { inputName, added: true };
}
