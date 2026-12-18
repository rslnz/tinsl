import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Project, Scene } from "../../../shared/scene/scene.js";
import { empty, sceneSnapshots } from "../persistence/storage.js";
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
  try {
    return localStorage.getItem(preference(scope)) !== "off";
  } catch {
    return true;
  }
}

interface AutoProps {
  scenes: Scene[];
  scope: string;
  connected: boolean;
  writable: boolean;
  saving: boolean;
  edited: string[];
  changes: number[];
  apply: (ids: number[]) => void;
}

export function useAutoApply({
  scenes,
  scope,
  connected,
  writable,
  saving,
  edited,
  changes,
  apply,
}: AutoProps) {
  const [auto, setAuto] = useState(() => readAuto(scope));
  const [queue, queueScenes] = useState<Set<string>>(() => new Set());
  const [retries, setRetries] = useState(0);
  const previous = useRef(edited);

  useEffect(() => {
    setAuto(readAuto(scope));
    setRetries(0);
  }, [scope]);

  const retryOrStop = useCallback(() => {
    setRetries((n) => {
      if (n + 1 < RETRY_DELAYS.length) return n + 1;
      queueScenes(new Set());
      return 0;
    });
  }, []);

  const enable = useCallback(
    (value: boolean) => {
      setAuto(value);
      setRetries(0);
      queueScenes(new Set(value ? changes.map((i) => scenes[i]?.key ?? "") : []));

      try {
        localStorage.setItem(preference(scope), value ? "on" : "off");
      } catch {
        // The setting still applies for this session.
      }
    },
    [scope, changes, scenes],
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
    () => changes.filter((i) => queue.has(scenes[i]?.key ?? "")),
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
