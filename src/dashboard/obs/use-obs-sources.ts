import { useEffect, useRef, useState } from "react";
import type { EditorAppState } from "../../shared/index.js";
import { widgetUrl } from "./obs-bindings.js";
import { type BrowserInput, isLiveInput, listBrowserInputs, listScenes } from "./obs-sources.js";
import { type ResolvedBinding, resolveBindings } from "./resolve-bindings.js";
import type { ObsSession, useObsConnection } from "./use-obs-connection.js";

interface Sources {
  session: ObsSession;
  inputs: BrowserInput[];
  scenes: Awaited<ReturnType<typeof listScenes>>;
  bindings: Map<string, ResolvedBinding>;
}

type Connection = Pick<
  ReturnType<typeof useObsConnection>,
  "session" | "sourceVersion" | "collectionChanging"
>;

async function readSources(session: ObsSession) {
  const [inputs, scenes] = await Promise.all([
    listBrowserInputs(session.client),
    listScenes(session.client),
  ]);

  return { session, inputs, scenes };
}

export function recoverableInputs(
  bindings: ReadonlyMap<string, ResolvedBinding>,
  inputs: BrowserInput[],
): BrowserInput[] {
  const claimed = new Set([...bindings.values()].map(({ binding }) => widgetUrl(binding)));

  return inputs.filter((input) => isLiveInput(input) && !claimed.has(input.url));
}

export function useObsSources(connection: Connection, widgets: EditorAppState["widgets"]) {
  const { session, sourceVersion, collectionChanging } = connection;
  const [sources, setSources] = useState<Sources | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [lookupError, setLookupError] = useState("");

  const latest = useRef(widgets);
  const widgetIds = JSON.stringify(widgets.map(({ id }) => id));

  useEffect(() => {
    latest.current = widgets;
  }, [widgets]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: OBS events and explicit refreshes invalidate the source inventory.
  useEffect(() => {
    if (!session || collectionChanging) {
      setSources(null);
      setLookupError("");
      return;
    }

    let active = true;
    void readSources(session)
      .then((current) => {
        if (!active) return;

        const bindings = resolveBindings(session.address, latest.current, current.inputs);
        setSources({ ...current, bindings });
        setLookupError("");
      })
      .catch((cause: unknown) => {
        if (active)
          setLookupError(cause instanceof Error ? cause.message : "Unable to list OBS sources");
      });
    return () => {
      active = false;
    };
  }, [session, sourceVersion, refresh, collectionChanging, widgetIds]);

  const ready = !collectionChanging && session && sources?.session === session ? sources : null;

  return {
    ready,
    setSources,
    lookupError,
    refreshSources: () => setRefresh((version) => version + 1),
  };
}
