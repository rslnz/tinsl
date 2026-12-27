import { type CSSProperties, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isEmptyShape, type Scene, sourceKey } from "../../../shared/scene/scene.js";
import { Button } from "../../ui/button.js";
import { Actions, Modal } from "../../ui/modal.js";
import { Select, SelectItem, SelectPopover } from "../../ui/select.js";
import selectStyles from "../../ui/select.module.css";
import { type SceneSummary, sceneLabel, sceneSummaries } from "../layer-summary.js";
import type { State } from "../obs/use-output.js";
import { SceneContext } from "../scene-context.js";
import { ScenePickerGrid, SceneThumb, scenePickerStyles } from "../scene-picker-grid.js";
import type { Session } from "../session.js";
import type { Studio } from "../use-studio.js";
import { type Backup, type Contents, destinations } from "./backup.js";
import s from "./backup-dialog.module.css";
import { importProject } from "./import-project.js";
import { type ImportMode, selectImport } from "./import-scenes.js";
import {
  inputs,
  inventory,
  matchSource,
  obsProject,
  type SceneChoice,
} from "./project-transfer.js";

interface Props {
  output: State;
  backup: Backup;
  studio: Studio;
  session: Session;
  close: () => void;
}

function useSubmit(
  { studio, session, close, output }: Props,
  file: Backup,
  selected: Contents,
  choices: SceneChoice[],
) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const latest = useRef<Session | null>(session);
  useLayoutEffect(() => {
    latest.current = session;
    return () => {
      latest.current = null;
    };
  }, [session]);

  async function submit(mode: ImportMode) {
    setBusy(true);
    fail("");

    try {
      await importProject({ file, selected, choices, mode }, output, studio, () => {
        const now = latest.current;
        return !!now && now.connected && now.writable && now.video === session.video;
      });
      close();
    } catch (cause) {
      fail(
        cause instanceof DOMException
          ? "Couldn’t save the project. Check browser storage."
          : cause instanceof Error
            ? cause.message
            : "Couldn’t import scenes.",
      );
      setBusy(false);
    }
  }

  return { submit, busy, error };
}

function MissingSources({
  data,
  scene,
  index,
  choice,
  change,
}: {
  data: Contents;
  scene: Scene;
  index: number;
  choice: SceneChoice;
  change: (choice: SceneChoice) => void;
}) {
  const missing = inputs(data.project, index).filter(
    (target) => !matchSource(target, scene, { key: choice.key, sources: new Map() }),
  );
  if (!missing.length) return null;

  return (
    <div className={s.sources}>
      <span className={s.subhead}>Match missing sources</span>
      {missing.map((target) => {
        const key = sourceKey(target);
        const value = matchSource(target, scene, choice)?.id ?? "";
        return (
          <div key={key} className={s.row}>
            <span className={s.name}>{target.input}</span>
            <Select
              label={`Source for ${target.input}`}
              value={value}
              invalid={!value}
              disabled={!scene.sources.length}
              placeholder={scene.sources.length ? "Choose source" : "No sources"}
              options={scene.sources.map((src) => ({ value: src.id, label: src.name }))}
              onChange={(id) =>
                change({ ...choice, sources: new Map(choice.sources).set(key, id) })
              }
            />
          </div>
        );
      })}
    </div>
  );
}

function SceneDropdown({
  label,
  scenes,
  localCounts,
  ratio,
  value,
  onChange,
}: {
  label: string;
  scenes: Scene[];
  localCounts: SceneSummary[];
  ratio: number;
  value: string;
  onChange: (key: string) => void;
}) {
  const selectedIndex = scenes.findIndex((entry) => entry.key === value);
  const selected = selectedIndex >= 0 ? scenes[selectedIndex] : undefined;

  return (
    <SelectPopover
      title={label}
      label={`${label}: ${selected?.name ?? "Skip scene"}`}
      trigger={
        <span className={s.triggerInner}>
          {selectedIndex >= 0 && <SceneThumb index={selectedIndex} size="sm" />}
          <span className={`${selectStyles.value} ${selected ? "" : selectStyles.placeholder}`}>
            {selected?.name ?? "Skip scene"}
          </span>
        </span>
      }
    >
      {(close) => (
        <div className={s.dropdownList} style={{ "--obs-ratio": ratio } as CSSProperties}>
          {scenes.map((entry, i) => (
            <SelectItem
              key={entry.key}
              className={s.dropdownItem}
              selected={entry.key === value}
              choose={() => onChange(entry.key)}
              close={close}
            >
              <SceneThumb index={i} size="sm" />
              <span className={scenePickerStyles.meta}>
                <span className={scenePickerStyles.name}>{entry.name}</span>
                <small>{sceneLabel(localCounts[i], "Empty")}</small>
              </span>
            </SelectItem>
          ))}
          <SelectItem
            className={s.skipItem}
            selected={!value}
            choose={() => onChange("")}
            close={close}
          >
            <span>Skip scene</span>
          </SelectItem>
        </div>
      )}
    </SelectPopover>
  );
}

function MultiSceneRow({
  data,
  scenes,
  localCounts,
  ratio,
  index,
  choice,
  change,
}: {
  data: Contents;
  scenes: Scene[];
  localCounts: SceneSummary[];
  ratio: number;
  index: number;
  choice: SceneChoice;
  change: (choice: SceneChoice) => void;
}) {
  const scene = scenes.find((entry) => entry.key === choice.key);
  const name = data.scenes[index]?.name ?? "Scene";
  const count = data.project.items.filter(
    (item) => item.scene === index && !isEmptyShape(item),
  ).length;

  return (
    <div className={s.sceneCard} data-skipped={!choice.key || undefined}>
      <div className={s.row}>
        <span className={s.label}>
          <span className={s.name}>{name}</span>
          {count > 0 && <small>{count}</small>}
        </span>
        <SceneDropdown
          label={`Destination for ${name}`}
          scenes={scenes}
          localCounts={localCounts}
          ratio={ratio}
          value={choice.key}
          onChange={(key) => change({ key, sources: new Map() })}
        />
      </div>

      {scene && (
        <MissingSources data={data} scene={scene} index={index} choice={choice} change={change} />
      )}
    </div>
  );
}

function problem(
  selected: Contents,
  choices: SceneChoice[],
  session: Pick<Session, "connected" | "writable" | "obsScenes">,
) {
  if (!session.connected || !session.writable) return "Connect to OBS to import scenes.";
  if (!choices.length) return "Choose at least one scene to import.";
  if (new Set(choices.map((c) => c.key)).size !== choices.length)
    return "Choose a different OBS scene for each imported scene.";

  for (const [index, choice] of choices.entries()) {
    const scene = session.obsScenes.find((entry) => entry.key === choice.key);
    if (!scene) return "Choose a destination scene.";
    if (inputs(selected.project, index).some((target) => !matchSource(target, scene, choice)))
      return scene.sources.length
        ? "Choose a matching OBS source."
        : "Choose a scene with a visible source.";
  }

  return "";
}

function summary(scenes: number, decorations: number, skipped = 0) {
  const base = `${scenes} ${scenes === 1 ? "scene" : "scenes"} · ${decorations} ${
    decorations === 1 ? "decoration" : "decorations"
  }`;
  return skipped > 0 ? `${base} · ${skipped} skipped` : base;
}

export function BackupDialog(props: Props) {
  const { backup, session, studio, close } = props;
  const [data] = useState(() => inventory(backup));
  const scenes = session.obsScenes;

  const [mappings, setMappings] = useState<SceneChoice[]>(() => {
    const automatic = destinations(data, scenes);
    const active = session.screen === "obs" ? studio.scene : session.program;
    return automatic.map((key) => ({
      key: key || (data.scenes.length === 1 ? (scenes[active]?.key ?? "") : ""),
      sources: new Map(),
    }));
  });

  const local = useMemo(() => obsProject(session, studio.project), [session, studio.project]);
  const localCounts = useMemo(() => sceneSummaries(local, scenes.length), [local, scenes.length]);
  const obsSceneContext = useMemo(
    () => ({ scenes, program: session.program, scope: session.scope }),
    [scenes, session.program, session.scope],
  );

  const { selected, choices } = selectImport(data, mappings);
  const { submit, busy, error } = useSubmit(props, backup, selected, choices);
  const invalid = problem(selected, choices, session);
  const warning = invalid || error;

  const hasExisting = choices.some((choice) => {
    const index = scenes.findIndex((entry) => entry.key === choice.key);
    const summary = localCounts[index];
    return !!summary && (summary.count > 0 || summary.emptyShapes > 0);
  });

  const singleScene =
    data.scenes.length === 1 ? scenes.find((entry) => entry.key === mappings[0]?.key) : undefined;

  const decorationCount = data.project.items.filter((item) => !isEmptyShape(item)).length;
  const skipped = data.scenes.length > 1 ? data.scenes.length - choices.length : 0;
  const ratio = session.ratio;
  const title = data.scenes.length === 1 ? "Import OBS scene" : "Import OBS scenes";

  return (
    <Modal title={title} close={close} busy={busy}>
      <p className={s.summary}>{summary(data.scenes.length, decorationCount, skipped)}</p>

      <SceneContext.Provider value={obsSceneContext}>
        <div className={s.body} style={{ "--obs-ratio": ratio } as CSSProperties}>
          {data.scenes.length === 1 && mappings[0] ? (
            <div className={s.single}>
              <ScenePickerGrid
                scenes={scenes}
                value={mappings[0].key}
                subtitle={(_, i) => sceneLabel(localCounts[i], "Empty")}
                onChange={(key) => setMappings([{ key, sources: new Map() }])}
              />
              {singleScene && (
                <MissingSources
                  data={data}
                  scene={singleScene}
                  index={0}
                  choice={mappings[0]}
                  change={(value) => setMappings([value])}
                />
              )}
            </div>
          ) : (
            <div className={s.scenes}>
              {mappings.map((choice, i) => (
                <MultiSceneRow
                  key={data.scenes[i]?.key}
                  data={data}
                  scenes={scenes}
                  localCounts={localCounts}
                  ratio={ratio}
                  index={i}
                  choice={choice}
                  change={(value) =>
                    setMappings((prev) => prev.map((c, j) => (j === i ? value : c)))
                  }
                />
              ))}
            </div>
          )}
        </div>
      </SceneContext.Provider>

      {warning && (
        <p role="alert" className={s.error}>
          {warning}
        </p>
      )}

      <Actions cancel={close}>
        {hasExisting ? (
          <>
            <Button disabled={busy || !!invalid} onClick={() => void submit("add")}>
              Add
            </Button>
            <Button
              disabled={busy || !!invalid}
              variant="primary"
              onClick={() => void submit("replace")}
            >
              Replace
            </Button>
          </>
        ) : (
          <Button
            disabled={busy || !!invalid}
            variant="primary"
            onClick={() => void submit("replace")}
          >
            Import
          </Button>
        )}
      </Actions>
    </Modal>
  );
}
