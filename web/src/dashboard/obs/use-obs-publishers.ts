import type { EditorAppState, EditorWidget } from "@tinsl/shared";
import { useEffect, useRef, useState } from "react";
import type { ResolvedBinding } from "./resolve-bindings.js";
import type { ObsSession } from "./use-obs-connection.js";
import type { useObsSources } from "./use-obs-sources.js";
import { WidgetPublisher } from "./widget-publisher.js";

type Publishers = Map<string, WidgetPublisher>;
type Sources = NonNullable<ReturnType<typeof useObsSources>["ready"]>;

function closePublisher(publishers: Publishers, id: string): void {
  publishers.get(id)?.close();
  publishers.delete(id);
}

function queueWidget(
  publisher: WidgetPublisher,
  widget: EditorWidget,
  app: EditorAppState,
  target: ResolvedBinding,
  full = false,
): void {
  if (!target.inputName) return;

  publisher.queue(
    {
      widget,
      app,
      target: { binding: target.binding, inputName: target.inputName },
    },
    full,
  );
}

function syncPublishers(
  publishers: Publishers,
  sources: Sources,
  app: EditorAppState,
  report: (id: string, status: string) => void,
): void {
  const linked = new Set<string>();

  for (const widget of app.widgets) {
    const target = sources.bindings.get(widget.id);
    if (!target?.inputName) continue;

    const publisher =
      publishers.get(widget.id) ??
      new WidgetPublisher(sources.session, (status) => report(widget.id, status));
    publishers.set(widget.id, publisher);
    linked.add(widget.id);
    queueWidget(publisher, widget, app, target);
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
  const [delivery, setDelivery] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!session) return;

    const current = publishers.current;

    return () => {
      for (const publisher of current.values()) publisher.close();
      current.clear();
      setDelivery({});
    };
  }, [session]);

  useEffect(() => {
    if (!sources) return;

    syncPublishers(publishers.current, sources, app, (id, status) => {
      setDelivery((previous) => ({ ...previous, [id]: status }));
    });
  }, [sources, app]);

  return {
    delivery,
    stop: (id: string) => closePublisher(publishers.current, id),
    resend(widget: EditorWidget, target?: ResolvedBinding) {
      const publisher = publishers.current.get(widget.id);
      if (publisher && target) queueWidget(publisher, widget, app, target, true);
    },
  };
}
