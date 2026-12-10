import type { WidgetConfig } from "@tinsl/shared";
import { isRecord } from "@tinsl/shared";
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

  const names = inputs.flatMap((input: unknown) =>
    isRecord(input) && typeof input.inputName === "string" ? [input.inputName] : [],
  );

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

async function addInputToScene(client: ObsClient, scene: string, inputName: string): Promise<void> {
  const items = await client.request("GetSceneItemList", { sceneName: scene });
  const list = Array.isArray(items.sceneItems) ? items.sceneItems : [];
  const alreadyInScene = list.some(
    (item: unknown) =>
      item && typeof item === "object" && "sourceName" in item && item.sourceName === inputName,
  );

  if (!alreadyInScene) {
    await client.request("CreateSceneItem", {
      sceneName: scene,
      sourceName: inputName,
    });
  }
}

export async function listScenes(client: ObsClient): Promise<string[]> {
  const { scenes } = await client.request("GetSceneList");
  if (!Array.isArray(scenes)) return [];
  return scenes.flatMap((scene: unknown) =>
    isRecord(scene) && typeof scene.sceneName === "string" ? [scene.sceneName] : [],
  );
}

export async function attachSource(
  client: ObsClient,
  binding: Binding,
  kind: WidgetConfig["type"],
  sceneName: string,
  width: number,
  height: number,
  preferred?: string,
): Promise<string> {
  const url = widgetUrl(binding);
  const existing = findInput(await listBrowserInputs(client), url, preferred);

  if (existing) {
    await addInputToScene(client, sceneName, existing);
    return existing;
  }

  const inputName = `tinsl ${kind} ${binding.id.slice(0, 8)}`;
  await client.request("CreateInput", {
    sceneName,
    inputName,
    inputKind: "browser_source",
    inputSettings: { url, width, height, shutdown: false, restart_when_active: false },
    sceneItemEnabled: true,
  });

  return inputName;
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
