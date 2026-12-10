import { useState } from "react";
import type { EditorWidget } from "../../shared/index.js";
import { widgetSize } from "../widget-snapshot.js";
import { claimLegacy, createBinding, loadBindings, saveBinding } from "./obs-bindings.js";
import { attachSource, type BrowserInput, replaceSource } from "./obs-sources.js";
import type { ResolvedBinding } from "./resolve-bindings.js";
import type { ObsSession } from "./use-obs-connection.js";
import { recoverableInputs, type useObsSources } from "./use-obs-sources.js";

interface PlacementRequest {
  session: ObsSession;
  widget: EditorWidget;
  target?: ResolvedBinding;
}

async function attachWidget(
  { session, widget, target }: PlacementRequest,
  scene: string,
  preferred?: string,
): Promise<void> {
  const { client, address } = session;

  const existing = target && (!target.legacy || target.duplicates?.includes(preferred ?? ""));
  const binding =
    loadBindings(address)[widget.id] ?? (existing ? target.binding : await createBinding());

  // Persist a new URL before issuing a request that could succeed after its reply is lost.
  if (!existing) saveBinding(address, widget.id, binding);

  const { width, height } = widgetSize(widget);
  const { inputName } = await attachSource(
    client,
    binding,
    widget.name,
    scene,
    width,
    height,
    preferred ?? binding.inputName,
  );

  saveBinding(address, widget.id, { ...binding, inputName });
  if (existing && target.legacy) claimLegacy(widget.id);
}

async function replaceWidget(
  session: ObsSession,
  widgetId: string,
  input: BrowserInput,
): Promise<void> {
  const binding = await createBinding();
  await replaceSource(session.client, input, binding);
  saveBinding(session.address, widgetId, { ...binding, inputName: input.name });
}

function placementActions(
  sources: ReturnType<typeof useObsSources>,
  widget: EditorWidget,
  setError: (message: string) => void,
) {
  const { ready, refreshSources } = sources;
  const target = ready?.bindings.get(widget.id);
  const recovery = ready ? recoverableInputs(ready.bindings, ready.inputs) : [];

  return {
    target,
    recovery: recovery.map(({ name }) => name),
    async attach(scene: string, preferred?: string) {
      if (!ready) throw new Error("OBS connection changed.");

      try {
        await attachWidget({ session: ready.session, widget, target }, scene, preferred);
      } finally {
        refreshSources();
      }
    },

    async rebind(name: string) {
      const input = recovery.find((source) => source.name === name);
      if (!ready || !input) return;
      setError("");

      try {
        await replaceWidget(ready.session, widget.id, input);
        refreshSources();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to replace widget");
      }
    },
  };
}

export function useObsPlacement(sources: ReturnType<typeof useObsSources>, widget: EditorWidget) {
  const [failure, setFailure] = useState<{
    session: ObsSession;
    widgetId: string;
    message: string;
  }>();

  const session = sources.ready?.session;
  const actions = placementActions(sources, widget, (message) => {
    if (session) setFailure(message ? { session, widgetId: widget.id, message } : undefined);
  });

  const error =
    failure && failure.session === session && failure.widgetId === widget.id ? failure.message : "";
  const sourceLinked = Boolean(actions.target?.inputName);
  return { ...actions, sourceLinked, error, clearError: () => setFailure(undefined) };
}
