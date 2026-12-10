import type { EditorAppState, EditorWidget } from "@tinsl/shared";
import { useState } from "react";
import { widgetSize } from "../widget-snapshot.js";
import { claimLegacy, createBinding, saveBinding } from "./obs-bindings.js";
import { attachSource, type BrowserInput, replaceSource } from "./obs-sources.js";
import type { ResolvedBinding } from "./resolve-bindings.js";
import type { ObsSession } from "./use-obs-connection.js";
import { recoverableInputs, type useObsSources } from "./use-obs-sources.js";

interface Placement {
  session: ObsSession;
  widgetId: string;
  scene: string;
}

interface PlacementRequest {
  session: ObsSession;
  widget: EditorWidget;
  app: EditorAppState;
  target?: ResolvedBinding;
}

async function attachWidget(
  { session, widget, app, target }: PlacementRequest,
  scene: string,
  preferred?: string,
): Promise<void> {
  const { client, address } = session;

  const existing = target && (!target.legacy || target.duplicates?.includes(preferred ?? ""));
  const binding = existing ? target.binding : await createBinding();

  // Persist a new URL before issuing a request that could succeed after its reply is lost.
  if (!existing) saveBinding(address, widget.id, binding);

  const { width, height } = widgetSize(widget.config, app);
  const inputName = await attachSource(
    client,
    binding,
    widget.config.type,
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
  app: EditorAppState,
  setPlacement: (placement?: Placement) => void,
) {
  const { ready, setError, refreshSources, setSources } = sources;
  const target = ready?.bindings.get(widget.id);
  const recovery = ready ? recoverableInputs(ready.session, ready.inputs) : [];

  return {
    target,
    recovery: recovery.map(({ name }) => name),
    async attach(scene: string, preferred?: string) {
      if (!ready) return false;
      setError("");

      try {
        await attachWidget({ session: ready.session, widget, app, target }, scene, preferred);
        setPlacement({ session: ready.session, widgetId: widget.id, scene });

        return true;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to attach widget");
        return false;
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

    unlink(stop: () => void) {
      if (!ready || !target || target.legacy) return;

      stop();
      saveBinding(ready.session.address, widget.id, null);

      const bindings = new Map(ready.bindings);
      bindings.delete(widget.id);
      setSources({ ...ready, bindings });
      setPlacement(undefined);
    },
  };
}

export function useObsPlacement(
  sources: ReturnType<typeof useObsSources>,
  widget: EditorWidget,
  app: EditorAppState,
) {
  const [placement, setPlacement] = useState<Placement>();

  const actions = placementActions(sources, widget, app, setPlacement);
  const sourceLinked = Boolean(actions.target?.inputName);
  const scene =
    sourceLinked &&
    placement?.session === sources.ready?.session &&
    placement?.widgetId === widget.id
      ? placement.scene
      : undefined;

  return { ...actions, sourceLinked, scene };
}
