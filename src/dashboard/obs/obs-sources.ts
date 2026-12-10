import { isRecord } from "../../shared/index.js";
import type { Binding } from "./obs-bindings.js";
import { widgetUrl } from "./obs-bindings.js";
import type { ObsClient } from "./obs-client.js";

export class DuplicateInputsError extends Error {
  constructor(readonly inputs: string[]) {
    super("Choose an OBS source for this widget.");
  }
}

export interface BrowserInput {
  name: string;
  url: string;
}

export async function listBrowserInputs(client: ObsClient): Promise<BrowserInput[]> {
  const { inputs } = await client.request("GetInputList", { inputKind: "browser_source" });
  if (!Array.isArray(inputs)) return [];

  const names = inputs.flatMap((input: unknown) => {
    if (!isRecord(input) || typeof input.inputName !== "string") return [];

    const uuid = typeof input.inputUuid === "string" ? input.inputUuid : undefined;
    return client.inputWasRemoved(input.inputName, uuid) ? [] : [input.inputName];
  });

  const results = await Promise.allSettled(
    names.map(async (name) => {
      const { inputSettings } = await client.request("GetInputSettings", { inputName: name });
      return {
        name,
        url:
          isRecord(inputSettings) && typeof inputSettings.url === "string" ? inputSettings.url : "",
      };
    }),
  );

  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

export function findInput(inputs: BrowserInput[], url: string, preferred?: string): string | null {
  const matches = inputs.filter((input) => input.url === url).map((input) => input.name);

  if (preferred && matches.includes(preferred)) return preferred;
  if (matches.length > 1) throw new DuplicateInputsError(matches);
  return matches[0] ?? null;
}

export function isLiveInput(input: BrowserInput): boolean {
  if (!URL.canParse(input.url)) return false;

  const url = new URL(input.url);
  const params = new URLSearchParams(url.hash.slice(1));

  return (
    url.origin === location.origin &&
    url.pathname === "/w" &&
    Boolean(params.get("live")) &&
    /^[A-Za-z0-9_-]{43}$/.test(params.get("key") ?? "")
  );
}

interface SceneItem {
  sourceName: string;
  sceneItemId?: number;
}

async function sceneItems(client: ObsClient, sceneName: string): Promise<SceneItem[]> {
  const { sceneItems } = await client.request("GetSceneItemList", { sceneName });
  if (!Array.isArray(sceneItems)) throw new Error("Unable to read OBS scene items.");

  return sceneItems.flatMap((item: unknown) =>
    isRecord(item) && typeof item.sourceName === "string"
      ? [
          {
            sourceName: item.sourceName,
            sceneItemId: typeof item.sceneItemId === "number" ? item.sceneItemId : undefined,
          },
        ]
      : [],
  );
}

export async function sceneHasSource(
  client: ObsClient,
  scene: string,
  sources: readonly string[],
): Promise<boolean> {
  if (!sources.length) return false;
  return (await sceneItems(client, scene)).some(({ sourceName }) => sources.includes(sourceName));
}

export async function removeWidgetFromScene(
  client: ObsClient,
  sceneName: string,
  binding: Binding,
  sources: readonly string[],
): Promise<void> {
  const inputs = await listBrowserInputs(client);
  const matching = new Set(
    inputs
      .filter(({ name, url }) => sources.includes(name) && url === widgetUrl(binding))
      .map(({ name }) => name),
  );
  const items = await sceneItems(client, sceneName);
  for (const item of items) {
    if (matching.has(item.sourceName) && item.sceneItemId !== undefined) {
      await client.request("RemoveSceneItem", {
        sceneName,
        sceneItemId: item.sceneItemId,
      });
    }
  }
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

export function visibleSceneNames(
  names: readonly string[],
  program: string | undefined,
  query: string,
): string[] {
  const search = query.trim().toLowerCase();
  const matches = names.filter((name) => name.toLowerCase().includes(search));
  if (program === undefined || !matches.includes(program)) return matches;

  return [program, ...matches.filter((name) => name !== program)];
}

export async function listScenes(client: ObsClient) {
  const { scenes, currentProgramSceneName } = await client.request("GetSceneList");

  return {
    names: sceneNamesInDisplayOrder(scenes),
    program: typeof currentProgramSceneName === "string" ? currentProgramSceneName : undefined,
  };
}

export async function attachSource(
  client: ObsClient,
  binding: Binding,
  name: string,
  sceneName: string,
  width: number,
  height: number,
  preferred?: string,
): Promise<{ inputName: string; added: boolean }> {
  const url = widgetUrl(binding);
  const inputs = await listBrowserInputs(client);
  const existing = findInput(inputs, url, preferred);

  if (existing) {
    const added = !(await sceneHasSource(client, sceneName, [existing]));
    if (added) await client.request("CreateSceneItem", { sceneName, sourceName: existing });
    return { inputName: existing, added };
  }

  const inputName = availableInputName(client, inputs, `tinsl ${name} ${binding.id.slice(0, 8)}`);
  await client.request("CreateInput", {
    sceneName,
    inputName,
    inputKind: "browser_source",
    inputSettings: { url, width, height, shutdown: false, restart_when_active: false },
    sceneItemEnabled: true,
  });

  return { inputName, added: true };
}

export async function replaceSource(
  client: ObsClient,
  input: BrowserInput,
  binding: Binding,
): Promise<void> {
  const current = (await listBrowserInputs(client)).find(({ name }) => name === input.name);
  if (current?.url !== input.url || !isLiveInput(current)) {
    throw new Error("OBS source changed. Select it again.");
  }

  await client.request("SetInputSettings", {
    inputName: input.name,
    inputSettings: { url: widgetUrl(binding) },
    overlay: true,
  });
}
