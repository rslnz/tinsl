import { useEffect, useRef, useState } from "react";
import type { EditorAppState, EditorWidget } from "../../shared/index.js";
import type { ResolvedBinding } from "./resolve-bindings.js";
import type { ObsSession } from "./use-obs-connection.js";
import type { useObsSources } from "./use-obs-sources.js";
import { WidgetPublisher, type WidgetUpdate } from "./widget-publisher.js";

type Publishers = Map<string, WidgetPublisher>;
type Sources = NonNullable<ReturnType<typeof useObsSources>["ready"]>;

function closePublisher(publishers: Publishers, id: string): void {
  publishers.get(id)?.close();
  publishers.delete(id);
}

function widgetUpdate(widget: EditorWidget, target?: ResolvedBinding): WidgetUpdate | undefined {
  if (!target?.inputName) return;

  return { widget, target: { binding: target.binding, inputName: target.inputName } };
}

function syncPublishers(
  publishers: Publishers,
  sources: Sources,
  app: EditorAppState,
  report: (id: string, error?: string) => void,
): void {
  const linked = new Set<string>();

  for (const widget of app.widgets) {
    const update = widgetUpdate(widget, sources.bindings.get(widget.id));
    if (!update) continue;

    const publisher =
      publishers.get(widget.id) ??
      new WidgetPublisher(sources.session, (error) => report(widget.id, error));
    publishers.set(widget.id, publisher);
    linked.add(widget.id);
    publisher.queue(update);
  }

  for (const id of publishers.keys()) {
    if (!linked.has(id)) closePublisher(publishers, id);
  }
}

export function useObsPublishers(
  session: ObsSession | null,
  sources: Sources | null,
  app: EditorAppState,
) {
  const publishers = useRef<Publishers>(new Map());
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    if (!session) return;

    const current = publishers.current;

    return () => {
      for (const publisher of current.values()) publisher.close();
      current.clear();
      setErrors({});
    };
  }, [session]);

  useEffect(() => {
    if (!sources) return;

    syncPublishers(publishers.current, sources, app, (id, error) => {
      setErrors((previous) => (previous[id] === error ? previous : { ...previous, [id]: error }));
    });
  }, [sources, app]);

  return {
    errors,
    async resend(widget: EditorWidget, target?: ResolvedBinding) {
      const publisher = publishers.current.get(widget.id);
      const update = widgetUpdate(widget, target);
      if (!publisher || !update) throw new Error("OBS source is unavailable.");

      await publisher.resend(update);
    },
  };
}
