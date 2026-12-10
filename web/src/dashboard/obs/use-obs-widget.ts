import { localAssetIds, type WidgetConfig } from "@tinsl/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { LiveAssets } from "./live-assets.js";
import {
  type Binding,
  createBinding,
  loadBindings,
  saveBindings,
  widgetUrl,
} from "./obs-bindings.js";
import { ObsClient } from "./obs-client.js";
import { emitEnvelope, makeEnvelope, markInitialized, scheduleRetries } from "./obs-publish.js";
import { attachSource, DuplicateInputsError, findInput, listScenes } from "./obs-sources.js";
import { useThrottledWidget } from "./use-throttled-widget.js";

export function useObsWidget(widget: WidgetConfig, width: number, height: number) {
  const pendingWidget = useThrottledWidget(widget);
  const client = useRef(new ObsClient());
  const assets = useRef(new LiveAssets());
  const [bindings] = useState(loadBindings);
  const lookupVersion = useRef(0);
  const imageRetries = useRef(new Set<number>());
  const initialized = useRef(new Set<string>());
  const mounted = useRef(false);
  const [connected, setConnected] = useState(false);
  const [scenes, setScenes] = useState<string[]>([]);
  const [binding, setBinding] = useState<Binding | null>(null);
  const [placement, setPlacement] = useState<{ id: string; scene: string } | null>(null);
  const [inputName, setInputName] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      client.current.close();
      for (const timer of imageRetries.current) window.clearTimeout(timer);
      imageRetries.current.clear();
    };
  }, []);

  const connect = useCallback(async (address: string, password: string) => {
    setError("");
    setDialogError("");
    setPlacement(null);
    try {
      await client.current.connect(address, password, () => {
        setConnected(false);
        setError("OBS disconnected. Reconnect to send changes.");
      });
      assets.current.reset();
      initialized.current.clear();
      setScenes(await listScenes(client.current));
      setConnected(true);
    } catch (cause) {
      client.current.close();
      setConnected(false);
      setError("");
      setDialogError(cause instanceof Error ? cause.message : "Unable to connect");
    }
  }, []);

  useEffect(() => {
    if (!connected) return;
    setDuplicates([]);
    const current = bindings[widget.type];
    if (!current) {
      setBinding(null);
      setInputName(null);
      return;
    }
    let cancelled = false;
    const version = ++lookupVersion.current;
    const url = widgetUrl(current);
    void findInput(client.current, url)
      .then((name) => {
        if (cancelled || version !== lookupVersion.current) return;
        setInputName(name);
        setBinding(name ? { ...current } : null);
      })
      .catch((cause: unknown) => {
        if (!cancelled && version === lookupVersion.current) {
          if (cause instanceof DuplicateInputsError) setDuplicates(cause.inputs);
          setError(cause instanceof Error ? cause.message : "Unable to find widget");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [bindings, connected, widget.type]);

  const attach = useCallback(
    async (scene: string, preferred?: string) => {
      setError("");
      setDialogError("");
      lookupVersion.current += 1;
      try {
        let current = bindings[widget.type];
        if (!current) {
          current = await createBinding();
          bindings[widget.type] = current;
          saveBindings(bindings);
        }

        const inputName = await attachSource(
          client.current,
          current,
          widget.type,
          scene,
          width,
          height,
          preferred,
        );
        assets.current.reset();
        initialized.current.delete(current.id);
        setDuplicates([]);
        setInputName(inputName);
        setBinding({ ...current });
        setPlacement({ id: current.id, scene });
        return true;
      } catch (cause) {
        if (cause instanceof DuplicateInputsError) setDuplicates(cause.inputs);
        setDialogError(cause instanceof Error ? cause.message : "Unable to attach widget");
        return false;
      }
    },
    [bindings, widget.type, width, height],
  );

  useEffect(() => {
    if (!connected || !binding || !inputName || bindings[widget.type]?.id !== binding.id) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const url = widgetUrl(binding);
      void findInput(client.current, url, inputName)
        .then((name) => {
          if (cancelled) return;
          if (!name) throw new Error("OBS source no longer exists");
          return client.current.request("SetInputSettings", {
            inputName: name,
            inputSettings: { width, height },
            overlay: true,
          });
        })
        .catch((cause: unknown) => {
          if (!cancelled)
            setError(cause instanceof Error ? cause.message : "Unable to resize widget");
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bindings, connected, binding, inputName, widget.type, width, height]);

  useEffect(() => {
    if (!connected || !binding) return;
    let cancelled = false;
    const retries = new Set<number>();
    const sendSnapshot = async () => {
      const current = bindings[pendingWidget.type];
      if (!current || current.id !== binding.id) return;
      current.revision += 1;
      const revision = current.revision;
      saveBindings(bindings);
      const assetIds = localAssetIds(pendingWidget);
      const images = await assets.current.forSnapshot(current.id, assetIds);
      const envelope = await makeEnvelope({ ...current, revision }, pendingWidget, images);
      if (!mounted.current) return;
      const send = () => emitEnvelope(client.current, envelope);
      await send();
      assets.current.markSent(current.id, assetIds);
      const initial = markInitialized(initialized.current, current.id);
      const persistent = initial || Boolean(images);
      scheduleRetries(
        send,
        persistent ? imageRetries.current : retries,
        !mounted.current || (cancelled && !persistent),
      );
    };
    const timer = window.setTimeout(() => {
      void sendSnapshot().catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : "Unable to send widget"),
      );
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      for (const retry of retries) window.clearTimeout(retry);
    };
  }, [bindings, connected, binding, pendingWidget]);

  const sourceLinked = Boolean(
    connected && binding && inputName && bindings[widget.type]?.id === binding.id,
  );

  const attachedScene =
    sourceLinked && placement?.id === binding?.id ? placement?.scene : undefined;

  return {
    connected,
    sourceLinked,
    attachedScene,
    scenes,
    duplicates,
    error,
    dialogError,
    connect,
    attach,
  };
}
