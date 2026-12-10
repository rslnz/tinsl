import type { useObsConnection } from "./use-obs-connection.js";

export type ObsSourceState = "unbound" | "unknown" | "missing" | "duplicates" | "linked";

export interface ObsAction {
  label: "Add to OBS" | "OBS scenes";
  indicator?: "ready" | "attention";
  hint?: string;
}

interface ObsActionState {
  connection: ReturnType<typeof useObsConnection>["status"];
  source: ObsSourceState;
  placed: boolean;
  error?: string;
}

export function placementFromScenes(
  membership: Readonly<Record<string, boolean | undefined>> | undefined,
  scenes?: readonly string[],
): boolean | undefined {
  if (!membership) return;

  const values = (scenes ?? Object.keys(membership)).map((scene) => membership[scene]);
  if (values.includes(true)) return true;
  if (!values.includes(undefined)) return false;
}

export function presentObsAction({ connection, source, placed, error }: ObsActionState): ObsAction {
  const label = placed ? "OBS scenes" : "Add to OBS";

  if (connection === "reconnecting") {
    return { label, indicator: "attention", hint: "Reconnecting to OBS…" };
  }

  if (error) return { label, indicator: "attention", hint: error };
  if (connection === "failed") {
    return {
      label,
      indicator: "attention",
      hint: "Unable to connect to OBS. Open the connection settings.",
    };
  }

  if (!placed && source !== "duplicates") return { label };

  switch (source) {
    case "linked":
      return { label, indicator: "ready", hint: "Widget source found in OBS." };
    case "missing":
      return {
        label,
        indicator: "attention",
        hint: "The saved source is missing from this scene collection.",
      };
    case "duplicates":
      return {
        label,
        indicator: "attention",
        hint: "Multiple OBS sources use this widget. Choose a source.",
      };
    case "unknown":
      return {
        label,
        indicator: "attention",
        hint:
          connection === "connected"
            ? "Checking the saved OBS source…"
            : "Connect to OBS to check the saved source.",
      };
    case "unbound":
      return { label };
  }
}
