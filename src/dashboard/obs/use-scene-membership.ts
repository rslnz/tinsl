import { useEffect, useState } from "react";
import { sceneHasSource } from "./obs-sources.js";
import type { ObsSession } from "./use-obs-connection.js";

type Membership = Record<string, boolean | undefined>;

interface SceneMembershipOptions {
  session?: ObsSession;
  address: string;
  widgetId: string;
  scenes?: readonly string[];
  inputs: readonly string[];
  version: number;
}

async function readMembership(
  session: ObsSession,
  scenes: string[],
  inputs: string[],
): Promise<Membership> {
  const entries = await Promise.all(
    scenes.map(async (scene) => {
      const present = await sceneHasSource(session.client, scene, inputs).catch(() => undefined);
      return [scene, present] as const;
    }),
  );

  return Object.fromEntries(entries);
}

export function useSceneMembership({
  session,
  address,
  widgetId,
  scenes,
  inputs,
  version,
}: SceneMembershipOptions) {
  const [checked, setChecked] = useState<Map<string, Membership>>(() => new Map());
  const [refresh, setRefresh] = useState(0);
  const endpoint = URL.canParse(address) ? new URL(address).href : address;
  const key = JSON.stringify([endpoint, widgetId]);
  const sceneNames = JSON.stringify(scenes ?? []);
  const inputNames = JSON.stringify(inputs);

  // biome-ignore lint/correctness/useExhaustiveDependencies: OBS scene events and completed actions invalidate membership.
  useEffect(() => {
    if (!session) return;

    let active = true;
    void readMembership(
      session,
      JSON.parse(sceneNames) as string[],
      JSON.parse(inputNames) as string[],
    ).then((membership) => {
      if (active) setChecked((previous) => new Map(previous).set(key, membership));
    });

    return () => {
      active = false;
    };
  }, [session, key, sceneNames, inputNames, version, refresh]);

  return { checked: checked.get(key), refresh: () => setRefresh((value) => value + 1) };
}
