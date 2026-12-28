import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { blank, type Scene } from "../../../shared/scene/scene.js";
import { IconButton } from "../../ui/icon-button.js";
import { IconDownload, IconEye, IconEyeOff } from "../../ui/icons.js";
import { MenuButton } from "../../ui/popover.js";
import { Action } from "../action.js";
import { type SceneSummary, sceneLabel, sceneSummaries } from "../layer-summary.js";
import { ConnectButton, ConnectionMenu, SceneWarning } from "../obs/publish.js";
import pub from "../obs/publish.module.css";
import { SyncSpinner } from "../obs/sync-status.js";
import type { State } from "../obs/use-output.js";
import { obsProject } from "../persistence/project-transfer.js";
import { exportScene } from "../persistence/quick-export.js";
import { SceneContext } from "../scene-context.js";
import { SceneThumb, SceneTitle, scenePickerStyles } from "../scene-picker-grid.js";
import type { Session } from "../session.js";
import s from "../studio.module.css";
import { TabBar, type TabEntry } from "../tab-bar.js";
import type { Studio } from "../use-studio.js";
import { Divider } from "./sidebar-divider.js";

export type SidebarTab = "widgets" | "obs" | "dock";

export function useSidebarTab(session: Session) {
  const [tab, setTab] = useState<SidebarTab>(() => (session.screen === "obs" ? "obs" : "widgets"));
  const prevScreen = useRef(session.screen);
  const { connected, screen: currentScreen, go } = session;

  useEffect(() => {
    const changed = prevScreen.current !== currentScreen;
    prevScreen.current = currentScreen;
    if (!changed) return;
    setTab((current) =>
      current === "dock" ? current : currentScreen === "obs" ? "obs" : "widgets",
    );
  }, [currentScreen]);

  useEffect(() => {
    if (tab === "obs" && connected && currentScreen !== "obs") go("obs");
  }, [tab, connected, currentScreen, go]);

  function selectTab(next: SidebarTab) {
    if (next === "widgets" && currentScreen !== "manual") {
      if (!go("manual")) return;
    } else if (next === "obs" && connected && currentScreen !== "obs") {
      if (!go("obs")) return;
    }

    setTab(next);
  }

  return { tab, selectTab };
}

interface Props {
  output: State;
  studio?: Studio;
  scene: number;
  go: (scene: number) => void;
  onExport?: () => void;
  onToggleScene?: (scene: number, hidden: boolean) => void;
}

function ObsIndicator({ session }: { session: Session }) {
  if (session.reconnecting) return <SyncSpinner label="Reconnecting to OBS…" />;
  if (session.connected) return <i className={pub.dot} />;
  if (session.busy) return <SyncSpinner label="Connecting to OBS…" />;
  if (session.status === "failed") return <i className={pub.lost} />;
  return null;
}

export function SidebarTabs({
  tab,
  session,
  onSelect,
}: {
  tab: SidebarTab;
  session: Session;
  onSelect: (next: SidebarTab) => void;
}) {
  const tabs: ReadonlyArray<TabEntry<SidebarTab>> = [
    { id: "widgets", label: "Widgets" },
    {
      id: "obs",
      label: (
        <>
          <span>OBS</span>
          <span className={pub.indicator}>
            <ObsIndicator session={session} />
          </span>
        </>
      ),
    },
    { id: "dock", label: "Dock" },
  ];

  return (
    <TabBar
      tabs={tabs}
      active={tab}
      label="Workspace mode"
      className={s.sidebarTabs}
      dataAttr={{ "data-sidebar-tabs": "" }}
      onSelect={onSelect}
    />
  );
}

export function ObsConnectPanel({ session }: { session: Session }) {
  return (
    <div className={s.obsPanel}>
      <strong className={s.obsPanelTitle}>Connect to OBS</strong>
      <p className={s.obsEmptyText}>
        Sync decorations directly to your OBS scenes over WebSocket without copying URLs.
      </p>
      <ConnectButton session={session} />
    </div>
  );
}

interface SceneRowData extends SceneSummary {
  entry: Scene;
  index: number;
  active: boolean;
  live: boolean;
  changed: boolean;
  warning?: ReactNode;
}

function SceneRow({
  row,
  onChoose,
  onExportHtml,
  onExportJson,
  onToggle,
}: {
  row: SceneRowData;
  onChoose: () => void;
  onExportHtml?: () => void;
  onExportJson: () => void;
  onToggle?: () => void;
}) {
  const { entry, index, active, live, changed, count, hidden, hasVisible, warning } = row;
  return (
    <div className={s.sceneRow} data-hidden={hidden}>
      <button
        type="button"
        aria-label={`Scene: ${entry.name}`}
        aria-pressed={active}
        onClick={onChoose}
      >
        <SceneThumb index={index} size="lg" live={live} />
        <span className={scenePickerStyles.meta}>
          <SceneTitle name={entry.name} changed={changed} nameClass={s.sceneName} />
          <small>{sceneLabel(row)}</small>
        </span>
      </button>
      {warning}
      {(count > 0 || hidden) && onToggle && (
        <IconButton
          quiet
          title={hidden ? `Show ${entry.name} decorations` : `Hide ${entry.name} decorations`}
          onClick={onToggle}
        >
          {hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
        </IconButton>
      )}
      <MenuButton screenKey={`scene:${entry.key}`} label={`Options for ${entry.name}`}>
        {(close) => (
          <>
            {onExportHtml && (
              <Action
                icon={<IconDownload />}
                disabled={!hasVisible}
                title={hasVisible ? "Export standalone HTML file" : "Add a decoration to export"}
                onClick={() => {
                  close();
                  onExportHtml();
                }}
              >
                Export HTML
              </Action>
            )}
            <Action
              icon={<IconDownload />}
              disabled={!count && !row.emptyShapes}
              title={
                count || row.emptyShapes
                  ? "Export scene backup (JSON)"
                  : "Add a decoration to export"
              }
              onClick={() => {
                close();
                onExportJson();
              }}
            >
              Export JSON
            </Action>
          </>
        )}
      </MenuButton>
    </div>
  );
}

function SceneList({ output, studio, scene, go, onExport, onToggleScene }: Props) {
  const { session, connected, changes, auto, syncing } = output;
  const { obsScenes, program, sidebar } = session;
  const list = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (scene === blank) return;

    const key = sidebar.requestedScene.current;
    sidebar.requestedScene.current = undefined;
    const index = obsScenes.findIndex((item) => item.key === key);
    if (index >= 0 && index !== scene) go(index);
  }, [scene, go, sidebar, obsScenes]);

  useEffect(() => {
    if (scene >= 0) list.current?.children[scene]?.scrollIntoView({ block: "nearest" });
  }, [scene]);

  function choose(index: number) {
    if (scene !== blank) {
      if (index !== scene) go(index);
      return;
    }

    sidebar.requestedScene.current = obsScenes[index]?.key;
    session.go("obs");
  }

  const obsSceneContext = useMemo(
    () => ({ scenes: obsScenes, program, scope: session.scope }),
    [obsScenes, program, session.scope],
  );

  const inWidgets = session.screen === "manual";
  const project = obsProject(session, studio?.project);
  const summaries = useMemo(
    () => sceneSummaries(project, obsScenes.length),
    [project, obsScenes.length],
  );

  function exportHtml(i: number) {
    choose(i);
    onExport?.();
  }

  return (
    <SceneContext.Provider value={obsSceneContext}>
      <div ref={list} className={s.sceneOptions}>
        {obsScenes.map((entry, i) => {
          const stats = summaries[i];
          if (!stats) return null;
          return (
            <SceneRow
              key={entry.key}
              row={{
                entry,
                index: i,
                active: !inWidgets && i === scene,
                live: i === program,
                changed: connected && (!auto || !syncing) && changes.includes(i),
                ...stats,
                warning: <SceneWarning session={session} name={entry.name} />,
              }}
              onChoose={() => choose(i)}
              onExportHtml={onExport ? () => exportHtml(i) : undefined}
              onExportJson={() => exportScene(session, i, project)}
              onToggle={onToggleScene ? () => onToggleScene(i, !stats.hidden) : undefined}
            />
          );
        })}
      </div>
    </SceneContext.Provider>
  );
}

export function Navigation(props: Props) {
  const { session } = props.output;
  const { sidebar, obsScenes, ratio } = session;
  if (!session.connected) return null;

  const height = sidebar.height ? `${sidebar.height}px` : undefined;

  return (
    <>
      <div
        className={s.sidebarHead}
        style={{ "--nav-height": height, "--obs-ratio": ratio } as CSSProperties}
      >
        <ConnectionMenu state={props.output} studio={props.studio} />
        {obsScenes.length > 0 && <SceneList {...props} />}
      </div>
      <Divider sidebar={sidebar} />
    </>
  );
}
