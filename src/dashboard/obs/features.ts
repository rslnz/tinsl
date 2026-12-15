import type { ObsClient } from "./obs-client.js";

const versions = new WeakMap<ObsClient, Promise<Set<string>>>();

export function requests(client: ObsClient): Promise<Set<string>> {
  const known = versions.get(client);
  if (known) return known;

  const result = client
    .request("GetVersion")
    .then(({ availableRequests }) => {
      const names = Array.isArray(availableRequests) ? availableRequests : [];

      return new Set(names.filter((name): name is string => typeof name === "string"));
    })
    .catch(() => new Set<string>());

  versions.set(client, result);
  return result;
}

export function supportsArchive(names: Set<string>): boolean {
  return names.has("GetSourcePrivateSettings") && names.has("SetSourcePrivateSettings");
}
