import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Project, Scene } from "../../../shared/scene/scene.js";
import { empty, read, sceneSnapshots, updateRange, write } from "../persistence/storage.js";
import { sameProject } from "./merge-published.js";

const RETRY_DELAYS = [80, 500, 1500] as const;

export function editedScenes(before: Project, after: Project, scenes: Scene[]): string[] {
  if (before === after) return [];
  const prior = sceneSnapshots(before, scenes.length);
  const next = sceneSnapshots(after, scenes.length);
  return scenes.flatMap(({ key }, i) =>
    sameProject(prior[i] ?? empty, next[i] ?? empty) ? [] : [key],
  );
}

function preference(scope: string) {
  return `tinsl-auto-${scope}`;
}

function readAuto(scope: string) {
  return read(preference(scope)) !== "off";
}

interface AutoProps {
  notify: (message: string) => void;
  scenes: Scene[];
  scope: string;
  connected: boolean;
  writable: boolean;
  saving: boolean;
  edited: string[];
  changes: number[];
  apply: (ids: number[]) => void;
}

function useAutoPreference(scope: string, notify: AutoProps["notify"]) {
  const key = preference(scope);
  const [auto, setAuto] = useState(() => readAuto(scope));
  const version = useRef(0);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    setAuto(readAuto(scope));
    if (!scope) return;

    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(key) : null;
    channelRef.current = channel;

    function refresh() {
      const current = ++version.current;
      void updateRange(key, key).then(
        () => {
          if (version.current === current) setAuto(readAuto(scope));
        },
        () => {
          if (version.current === current) notify("Couldn’t read Auto Apply settings.");
        },
      );
    }

    if (channel) channel.onmessage = refresh;
    window.addEventListener("focus", refresh);
    refresh();

    return () => {
      version.current++;
      channelRef.current = null;
      channel?.close();
      window.removeEventListener("focus", refresh);
    };
  }, [scope, key, notify]);

  const save = useCallback(
    (value: boolean) => {
      version.current++;
      setAuto(value);
      void write(key, value ? "on" : "off").then((saved) => {
        if (!saved) return notify("Couldn’t save Auto Apply settings.");
        channelRef.current?.postMessage("changed");
      });
    },
    [key, notify],
  );
  return { auto, save };
}

export function useAutoApply({
  notify,
  scenes,
  scope,
  connected,
  writable,
  saving,
  edited,
  changes,
  apply,
}: AutoProps) {
  const { auto, save } = useAutoPreference(scope, notify);
  const [queue, queueScenes] = useState<Set<string>>(() => new Set());
  const [retries, setRetries] = useState(0);
  const previous = useRef(edited);

  useEffect(() => {
    if (!auto) {
      setRetries(0);
      queueScenes(new Set());
    }
  }, [auto]);

  const retryOrStop = useCallback(() => {
    setRetries((n) => {
      if (n + 1 < RETRY_DELAYS.length) return n + 1;
      queueScenes(new Set());
      return 0;
    });
  }, []);

  const enable = useCallback(
    (value: boolean) => {
      save(value);
      setRetries(0);
      queueScenes(new Set(value ? changes.flatMap((i) => (scenes[i] ? [scenes[i].key] : [])) : []));
    },
    [save, changes, scenes],
  );

  // Catalog refreshes, scene selection and draft restoration are not edits.
  useLayoutEffect(() => {
    if (previous.current === edited) return;
    previous.current = edited;
    if (!auto || !edited.length) return;

    setRetries(0);
    queueScenes((pending) => new Set([...pending, ...edited]));
  }, [auto, edited]);

  const pending = useMemo(
    () =>
      changes.filter((i) => {
        const key = scenes[i]?.key;
        return Boolean(key && queue.has(key));
      }),
    [changes, queue, scenes],
  );

  const latest = useRef({ apply, pending });

  useLayoutEffect(() => {
    latest.current = { apply, pending };
  }, [apply, pending]);

  // Keep the deadline while a slider moves, but always send its latest value.
  useEffect(() => {
    if (!auto || !queue.size || !connected || !writable || saving) return;

    if (!pending.length) {
      queueScenes(new Set());
      setRetries(0);
      return;
    }

    const delay = RETRY_DELAYS[retries] ?? RETRY_DELAYS[0];
    const timer = window.setTimeout(() => {
      const { apply, pending } = latest.current;

      if (pending.length) apply(pending);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [auto, connected, writable, saving, pending.length, queue.size, retries]);

  return { auto, enable, queued: auto && writable && pending.length > 0, retryOrStop };
}
