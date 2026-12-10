import type { EditorAppState } from "../../shared/index.js";
import { selectedWidget } from "../state/editor-project.js";
import { type ObsSourceState, placementFromScenes, presentObsAction } from "./obs-action.js";
import { loadSavedBinding } from "./obs-bindings.js";
import { useObsConnection } from "./use-obs-connection.js";
import { useObsPlacement } from "./use-obs-placement.js";
import { useObsPublishers } from "./use-obs-publishers.js";
import { useObsSources } from "./use-obs-sources.js";
import { useSceneMembership } from "./use-scene-membership.js";

export function useObsWidget(app: EditorAppState) {
  const connection = useObsConnection();
  const sources = useObsSources(connection, app.widgets);
  const session = connection.collectionChanging ? null : connection.session;
  const publishers = useObsPublishers(session, sources.ready, app);

  const widget = selectedWidget(app);
  const { target, sourceLinked, attach, rebind, recovery, error, clearError } = useObsPlacement(
    sources,
    widget,
  );

  const saved = sources.ready ? undefined : loadSavedBinding(connection.address, widget.id);
  const source = widgetSourceState(target, Boolean(saved));
  const deliveryError = sourceLinked ? publishers.errors[widget.id] : undefined;
  const dialogError = error || sources.lookupError || connection.error || deliveryError;
  const scenes = sources.ready?.scenes;
  const sceneInputs = target?.inputName ? [target.inputName] : (target?.duplicates ?? []);
  const membership = useSceneMembership({
    session: sources.ready?.session,
    address: connection.address,
    widgetId: widget.id,
    scenes: scenes?.names,
    inputs: sceneInputs,
    version: connection.sourceVersion,
  });
  const placed =
    placementFromScenes(membership.checked, scenes?.names) ??
    Boolean((target?.binding ?? saved)?.inputName);
  const action = presentObsAction({
    connection: connection.status,
    source,
    placed,
    error: dialogError,
  });

  return {
    ...connection,
    action,
    dialogError,
    sourceLinked,
    lookupError: sources.lookupError,
    refreshSources: sources.refreshSources,
    scenes,
    sceneMembership: membership.checked,
    refreshSceneMembership: membership.refresh,
    sceneSession: sources.ready?.session,
    sceneBinding: target?.binding,
    sceneInputs,
    recovery,
    openSettings() {
      clearError();
      sources.refreshSources();
      membership.refresh();
    },
    attach,
    rebind,
    resend: () => publishers.resend(widget, target),
  };
}

function widgetSourceState(
  target: ReturnType<typeof useObsPlacement>["target"],
  saved: boolean,
): ObsSourceState {
  if (target?.inputName) return "linked";
  if (target?.duplicates?.length) return "duplicates";
  if (target) return "missing";
  if (saved) return "unknown";

  return "unbound";
}
