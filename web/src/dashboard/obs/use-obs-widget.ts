import type { EditorAppState } from "@tinsl/shared";
import { selectedWidget } from "../state/editor-project.js";
import { useObsConnection } from "./use-obs-connection.js";
import { useObsPlacement } from "./use-obs-placement.js";
import { useObsPublishers } from "./use-obs-publishers.js";
import { useObsSources } from "./use-obs-sources.js";

export function useObsWidget(app: EditorAppState) {
  const connection = useObsConnection();
  const sources = useObsSources(connection, app.widgets);
  const session = connection.collectionChanging ? null : connection.session;
  const publishers = useObsPublishers(session, sources.ready, app);

  const widget = selectedWidget(app);
  const { target, sourceLinked, scene, attach, rebind, unlink, recovery } = useObsPlacement(
    sources,
    widget,
    app,
  );

  const sourceMissing = Boolean(target && !sourceLinked && !target.duplicates?.length);

  return {
    ...connection,
    dialogError: sources.error || connection.error,
    delivery: sourceLinked ? publishers.delivery[widget.id] : undefined,
    sourceLinked,
    sourceMissing,
    legacyMissing: Boolean(target?.legacy && !target.duplicates?.length),
    summary: obsSummary(connection.status, sourceMissing, scene),
    scenes: sources.ready?.scenes ?? [],
    duplicates: target?.duplicates ?? [],
    recovery,
    canUnlink: Boolean(target && !target.legacy),
    openSettings() {
      sources.setError("");
      sources.refreshSources();
    },
    attach,
    rebind,
    resend: () => publishers.resend(widget, target),
    unlink: () => unlink(() => publishers.stop(widget.id)),
  };
}

function obsSummary(
  status: ReturnType<typeof useObsConnection>["status"],
  sourceMissing: boolean,
  scene?: string,
): string {
  if (status === "reconnecting") return "Reconnecting to OBS…";
  if (status === "failed") return "OBS connection failed";
  if (sourceMissing) return "OBS source not found";
  if (scene) return `Widget added to “${scene}”.`;
  return status === "connected" ? "OBS connected" : "";
}
