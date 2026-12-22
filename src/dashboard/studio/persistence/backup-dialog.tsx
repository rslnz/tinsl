import { useLayoutEffect, useRef, useState } from "react";
import { type Scene, sourceKey } from "../../../shared/scene/scene.js";
import { Button } from "../../ui/button.js";
import { Actions, Modal } from "../../ui/modal.js";
import { Select } from "../../ui/select.js";
import { Warning } from "../../ui/warning.js";
import type { State } from "../obs/use-output.js";
import type { Session, Workspace } from "../session.js";
import type { Studio } from "../use-studio.js";
import { type Backup, type Contents, destinations, downloadBackup } from "./backup.js";
import s from "./backup-dialog.module.css";
import { DraftChoices } from "./draft-choices.js";
import { type ImportPlan, importProject } from "./import-project.js";
import { type DraftPolicy, hasDraft, selectImport } from "./import-scenes.js";
import {
  inputs,
  inventory,
  matchSource,
  obsDocument,
  type SceneChoice,
  subset,
} from "./project-transfer.js";
import { serializeWidget } from "./widget-storage.js";

function useSelection(count: number) {
  const all = () => new Set(Array.from({ length: count }, (_, i) => i));
  const [ids, set] = useState(all);
  return {
    ids,
    toggle(i: number) {
      const next = new Set(ids);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      set(next);
    },
    toggleAll: () => set(ids.size === count ? new Set() : all()),
  };
}

function Group({
  title,
  names,
  selection,
}: {
  title: string;
  names: string[];
  selection: ReturnType<typeof useSelection>;
}) {
  const { ids, toggle, toggleAll } = selection;
  const [keys] = useState(() => names.map((name, index) => `${index}-${name}`));
  if (!names.length) return null;
  return (
    <section className={s.group}>
      <label className={s.heading}>
        <input
          type="checkbox"
          aria-label={title}
          checked={ids.size === names.length}
          ref={(node) => {
            if (node) node.indeterminate = ids.size > 0 && ids.size < names.length;
          }}
          onChange={toggleAll}
        />
        {title}
        <small>
          {ids.size} / {names.length}
        </small>
      </label>
      {names.map((name, i) => (
        <div key={keys[i]} className={s.entry}>
          <label>
            <input type="checkbox" checked={ids.has(i)} onChange={() => toggle(i)} />
            <span>{name}</span>
          </label>
        </div>
      ))}
    </section>
  );
}

interface Props {
  output: State;
  backup: Backup | null;
  studio: Studio;
  session: Session;
  workspace: Workspace;
  close: () => void;
}

function localData({ session, workspace, studio }: Props): Contents {
  const project = workspace === "obs" ? studio.project : obsDocument(session).project;
  const widgets = session.widgets.list.flatMap((entry) => serializeWidget(entry) ?? []);
  return { scenes: session.obsScenes, project, widgets };
}

function useSubmit({ studio, session, close, output }: Props, plan: ImportPlan) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const latest = useRef<Session | null>(session);
  useLayoutEffect(() => {
    latest.current = session;
    return () => {
      latest.current = null;
    };
  }, [session]);

  async function submit() {
    setBusy(true);
    fail("");
    try {
      await importProject(plan, output, studio, () => {
        const now = latest.current;
        return (
          !!now &&
          (!plan.choices.length || (now.connected && now.writable && now.video === session.video))
        );
      });
      close();
    } catch (cause) {
      fail(
        cause instanceof DOMException
          ? "Couldn’t save the project. Check browser storage."
          : cause instanceof Error
            ? cause.message
            : "Couldn’t save project.",
      );
      setBusy(false);
    }
  }

  return { submit, busy, error };
}

function ExportDialog(props: Props) {
  const [data] = useState(() => inventory(localData(props)));
  const widgets = data.widgets ?? [];
  const widgetSet = useSelection(widgets.length);
  const sceneSet = useSelection(data.scenes.length);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");

  async function download() {
    setBusy(true);
    try {
      await downloadBackup(subset(data, sceneSet.ids, widgetSet.ids));
      props.close();
    } catch {
      fail("Couldn’t export project. Check that all images are available.");
      setBusy(false);
    }
  }

  return (
    <Modal title="Export project" close={props.close} busy={busy}>
      {props.session.widgets.incompatible.length > 0 && (
        <Warning>
          Incompatible widgets excluded from this backup:{" "}
          {props.session.widgets.incompatible.map((entry) => entry.name).join(", ")}.
        </Warning>
      )}
      <Group title="Widgets" names={widgets.map((w) => w.name)} selection={widgetSet} />
      <Group title="OBS scenes" names={data.scenes.map((s) => s.name)} selection={sceneSet} />
      {!props.session.connected && <p>Connect OBS to include scene decorations.</p>}
      {!widgets.length && !data.scenes.length && <p>No widgets or decorations to export.</p>}
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      <Actions cancel={props.close}>
        <Button
          variant="primary"
          disabled={busy || (!sceneSet.ids.size && !widgetSet.ids.size)}
          onClick={download}
        >
          Download JSON
        </Button>
      </Actions>
    </Modal>
  );
}

interface MappingProps {
  data: Contents;
  scenes: Scene[];
  index: number;
  choice: SceneChoice;
  skipped: boolean;
  automatic?: string;
  change: (choice: SceneChoice) => void;
}

function Mapping({ data, scenes, index, choice, skipped, automatic, change }: MappingProps) {
  const scene = scenes.find((s) => s.key === choice.key);
  const name = data.scenes[index]?.name;
  const showScene = data.scenes.length === 1 || !automatic || choice.key !== automatic;
  const missing = inputs(data.project, index).filter(
    (target) =>
      scene && !skipped && !matchSource(target, scene, { key: choice.key, sources: new Map() }),
  );
  if (!showScene && !missing.length && scene) return null;
  return (
    <div className={s.fields}>
      <div className={s.source}>
        <span>{data.scenes.length === 1 ? "To scene" : name}</span>
        <Select
          label={`Destination for ${name}`}
          value={choice.key}
          invalid={!scene}
          placeholder="Choose scene"
          options={scenes.map((s) => ({ value: s.key, label: s.name }))}
          onChange={(key) => change({ key, sources: new Map() })}
        />
      </div>

      {scene &&
        missing.map((target) => {
          const key = sourceKey(target);
          const value = matchSource(target, scene, choice)?.id ?? "";
          return (
            <div key={key} className={s.source}>
              <span>{target.input}</span>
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

function problem({ selected, choices }: ImportPlan, session: Session) {
  if (!choices.length) return "";
  if (!session.connected || !session.writable) return "Connect to OBS to import scenes.";
  if (choices.some((c) => !c.key)) return "Choose a destination for each unmatched scene.";
  if (new Set(choices.map((c) => c.key)).size !== choices.length)
    return "Choose a different destination for each scene.";
  for (const [index, c] of choices.entries()) {
    const scene = session.obsScenes.find((s) => s.key === c.key);
    if (!scene) return "Choose a destination scene.";
    if (inputs(selected.project, index).some((t) => !matchSource(t, scene, c)))
      return scene.sources.length
        ? "Choose a matching OBS source."
        : "Choose a scene with a visible source.";
  }

  return "";
}

function useMappings({ session, studio, output }: Props, data: Contents) {
  const scenes = session.obsScenes;
  const automatic = destinations(data, scenes);
  const [mappings, setMappings] = useState<SceneChoice[]>(() => {
    const active = session.screen === "obs" ? studio.scene : session.program;
    return automatic.map((key) => ({
      key: data.scenes.length === 1 ? (scenes[active]?.key ?? key) : key,
      sources: new Map(),
    }));
  });
  const local = obsDocument(session).project;
  const keys = new Set(mappings.map((c) => c.key));
  const affected = scenes.filter(
    (scene, index) => keys.has(scene.key) && hasDraft(local, index, output.outputs),
  );
  const dirty = new Set(affected.map((s) => s.key));
  const signature = JSON.stringify([...dirty].sort());
  const [decision, decide] = useState<{ signature: string; policy: DraftPolicy }>();
  const policy = decision?.signature === signature ? decision.policy : "skip";
  const changePolicy = (value: DraftPolicy) => decide({ signature, policy: value });
  const change = (index: number, value: SceneChoice) =>
    setMappings((prev) => prev.map((c, i) => (i === index ? value : c)));
  return { mappings, automatic, change, affected, dirty, policy, changePolicy };
}

function summary(widgets: number, scenes: number, decorations: number) {
  return [
    [widgets, "widget"],
    [scenes, "scene"],
    [decorations, "decoration"],
  ]
    .filter(([count]) => count)
    .map(([count, label]) => `${count} ${label}${count === 1 ? "" : "s"}`)
    .join(" · ");
}

function outcome(count: number, widgets: number) {
  if (!count) return widgets ? "Only widgets will be added." : "All scenes would be skipped.";
  return `Updates ${count} ${count === 1 ? "scene" : "scenes"} in OBS now.`;
}

function ImportDialog(props: Props & { backup: Backup }) {
  const { backup, session, output, close } = props;
  const [data] = useState(() => inventory(backup));
  const { mappings, automatic, change, affected, dirty, policy, changePolicy } = useMappings(
    props,
    data,
  );
  const available = session.connected ? mappings : [];
  const plan = { file: backup, ...selectImport(data, available, dirty, policy, session.dock) };
  const { selected, choices } = plan;
  const { submit, busy, error } = useSubmit(props, plan);
  const invalid = problem(plan, session);
  const warning = invalid || error;
  const widgets = selected.widgets?.length ?? 0;
  const count = choices.length;
  const none = !count && !widgets;
  const skipped = dirty.size > 0 && policy === "skip";
  const disabled = busy || none || !!invalid || (count > 0 && output.syncing);

  return (
    <Modal title="Import project" close={close} busy={busy}>
      <div className={s.overview}>
        <strong>
          {summary(data.widgets?.length ?? 0, data.scenes.length, data.project.items.length)}
        </strong>
        {session.dock && !!data.widgets?.length && <span>Widgets require Studio.</span>}
      </div>
      {!session.connected && !!data.scenes.length && (
        <p>Connect OBS to import scene decorations.</p>
      )}
      {available.map((choice, i) => (
        <Mapping
          key={data.scenes[i]?.key}
          data={data}
          scenes={session.obsScenes}
          index={i}
          choice={choice}
          automatic={
            available.some((other, j) => i !== j && other.key === choice.key)
              ? undefined
              : automatic[i]
          }
          skipped={skipped && dirty.has(choice.key)}
          change={(value) => change(i, value)}
        />
      ))}
      <DraftChoices names={affected.map((s) => s.name)} policy={policy} change={changePolicy} />
      {available.length > 0 && !warning && <p>{outcome(count, widgets)}</p>}
      {warning && (
        <p role="alert" className={s.error}>
          {warning}
        </p>
      )}
      <Actions cancel={close}>
        <Button
          disabled={disabled}
          variant={policy === "discard" ? "danger" : "primary"}
          onClick={submit}
        >
          {count ? "Import and apply" : "Import"}
        </Button>
      </Actions>
    </Modal>
  );
}

export function BackupDialog(props: Props) {
  return props.backup ? (
    <ImportDialog {...props} backup={props.backup} />
  ) : (
    <ExportDialog {...props} />
  );
}
