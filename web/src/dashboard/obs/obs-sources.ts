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

export async function findInput(
  client: ObsClient,
  url: string,
  preferred?: string,
): Promise<string | null> {
  const result = await client.request("GetInputList", { inputKind: "browser_source" });
  const inputs = Array.isArray(result.inputs) ? result.inputs : [];
  const matches: string[] = [];
  for (const input of inputs) {
    if (
      !input ||
      typeof input !== "object" ||
      !("inputName" in input) ||
      typeof input.inputName !== "string"
    )
      continue;
    const settings = await client.request("GetInputSettings", { inputName: input.inputName });
    const values = settings.inputSettings;
    if (values && typeof values === "object" && "url" in values && values.url === url) {
      matches.push(input.inputName);
    }
  }
  if (preferred && matches.includes(preferred)) return preferred;
  if (matches.length > 1) throw new DuplicateInputsError(matches);
  return matches[0] ?? null;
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
  const existing = await findInput(client, url, preferred);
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
