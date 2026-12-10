import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/button.js";
import formStyles from "../ui/form.module.css";
import { IconButton } from "../ui/icon-button.js";
import { ICON_SIZE, IconBroadcast, IconMinus, IconPlus } from "../ui/icons.js";
import listStyles from "../ui/list.module.css";
import { Notice } from "../ui/notice.js";
import { SelectField } from "../ui/select-field.js";
import styles from "./obs-dialog.module.css";
import { removeWidgetFromScene, visibleSceneNames } from "./obs-sources.js";
import type { useObsWidget } from "./use-obs-widget.js";

type Obs = ReturnType<typeof useObsWidget>;

interface SceneRowProps {
  name: string;
  onAir: boolean;
  obs: Obs;
  add: (scene: string) => Promise<void>;
}

function SceneRow({ name, onAir, obs, add }: SceneRowProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const present = obs.sceneMembership?.[name];
  const lookupFailed = present === undefined && Object.hasOwn(obs.sceneMembership ?? {}, name);

  async function change() {
    if (!obs.sceneSession || present === undefined) return;
    setBusy(true);
    setError("");

    try {
      if (present && obs.sceneBinding) {
        await removeWidgetFromScene(
          obs.sceneSession.client,
          name,
          obs.sceneBinding,
          obs.sceneInputs,
        );
      } else {
        await add(name);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this scene.");
    } finally {
      setBusy(false);
      obs.refreshSceneMembership();
    }
  }

  const action = present ? "Remove" : "Add";
  return (
    <li className={styles.sceneItem}>
      <div className={styles.sceneRow}>
        <div className={styles.sceneLabel}>
          <strong>{name}</strong>
          {onAir && (
            <span className={styles.onAir} role="img" aria-label="On air" title="On air">
              <IconBroadcast size={ICON_SIZE.sm} />
            </span>
          )}
        </div>
        {lookupFailed ? (
          <Button onClick={obs.refreshSceneMembership}>Retry</Button>
        ) : (
          <IconButton
            title={`${action} · ${name}`}
            danger={present}
            quiet
            aria-busy={busy}
            disabled={busy || present === undefined}
            onClick={() => void change()}
          >
            {present ? <IconMinus size={ICON_SIZE.sm} /> : <IconPlus size={ICON_SIZE.sm} />}
          </IconButton>
        )}
      </div>
      {(error || lookupFailed) && (
        <Notice tone="error">{error || "Could not check this scene."}</Notice>
      )}
    </li>
  );
}

function SourceRecovery({ obs }: { obs: Obs }) {
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);

  async function rebind() {
    setBusy(true);
    try {
      await obs.rebind(selected);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={formStyles.form}>
      <SelectField
        label="Previous tinsl source"
        disabled={busy}
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
      >
        <option value="">Choose a source</option>
        {obs.recovery.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </SelectField>
      <Button disabled={busy || !obs.recovery.includes(selected)} onClick={() => void rebind()}>
        Reuse selected source
      </Button>
    </div>
  );
}

export function ObsScenes({ obs }: { obs: Obs }) {
  const [query, setQuery] = useState("");
  const adds = useRef(Promise.resolve());
  const current = useRef(obs);

  useEffect(() => {
    current.current = obs;
  }, [obs]);

  function add(scene: string) {
    const session = obs.sceneSession;
    const work = adds.current.then(async () => {
      if (!session || session !== current.current.sceneSession)
        throw new Error("OBS connection changed.");
      const active = current.current;
      await active.attach(scene, active.sceneInputs[0]);
    });

    adds.current = work.catch(() => {});
    return work;
  }

  if (obs.lookupError) return <Button onClick={obs.refreshSources}>Retry scene lookup</Button>;
  if (!obs.scenes) return <p role="status">Loading OBS scenes…</p>;
  if (!obs.scenes.names.length) return <p>Create a scene in OBS to add this widget.</p>;

  const { names, program } = obs.scenes;
  const visible = visibleSceneNames(names, program, query);

  return (
    <>
      {names.length > 1 && (
        <input
          className={formStyles.field}
          type="search"
          aria-label="Search scenes"
          placeholder="Search scenes…"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      {!visible.length && <p role="status">No matching scenes.</p>}
      <ul className={`${styles.sceneList} ${listStyles.scrollable}`} aria-label="OBS scenes">
        {visible.map((name) => (
          <SceneRow key={name} name={name} onAir={program === name} obs={obs} add={add} />
        ))}
      </ul>
      {!obs.sourceLinked && obs.recovery.length > 0 && <SourceRecovery obs={obs} />}
    </>
  );
}
