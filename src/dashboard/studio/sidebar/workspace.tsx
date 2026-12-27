import type { CSSProperties } from "react";
import {
  type Source,
  screen,
  setSceneHidden,
  setSourceHidden,
  sourceKey,
} from "../../../shared/scene/scene.js";
import type { StandaloneOutput } from "../../../shared/widget/standalone-frame.js";
import { DockSetupPanel } from "../../dock/setup.js";
import type { State } from "../obs/use-output.js";
import { WidgetExportBar } from "../persistence/export-bar.js";
import s from "../studio.module.css";
import type { Studio } from "../use-studio.js";
import {
  Navigation,
  ObsConnectPanel,
  type SidebarTab,
  SidebarTabs,
  useSidebarTab,
} from "./navigation.js";
import { Divider } from "./sidebar-divider.js";
import { SourceList } from "./source-tree.js";
import { WidgetPicker } from "./widget-picker.js";
import { WidgetTree } from "./widget-tree.js";

interface SourcePanelProps {
  output: State;
  studio: Studio;
  inspect: () => void;
}

function SidebarContent({
  tab,
  obsReady,
  studio,
  output,
  inspect,
  onToggleSource,
}: SourcePanelProps & {
  tab: SidebarTab;
  obsReady: boolean;
  onToggleSource: (src: Source, hidden: boolean) => void;
}) {
  const { session } = output;
  const { scene, items, item, focus, target, anchor } = studio;

  if (tab === "dock") return <DockSetupPanel />;
  if (tab === "obs" && !obsReady) return <ObsConnectPanel session={session} />;
  if (studio.layout) {
    return (
      <div className={s.widgetContext}>
        <WidgetTree studio={studio} session={session} inspect={inspect} />
      </div>
    );
  }

  const activeSource = item?.target ?? anchor ?? screen;
  const activeKey = sourceKey(activeSource);
  const sourceItems = items.filter((entry) => sourceKey(entry.target) === activeKey);

  return (
    <>
      <SourceList
        scene={scene}
        items={items}
        project={studio.project}
        session={session}
        active={activeSource}
        onSelect={(src) => {
          const key = sourceKey(src);
          const first = window.matchMedia(
            "(max-width: 639px), (min-width: 880px) and (max-width: 1199px)",
          ).matches
            ? undefined
            : items.find((entry) => sourceKey(entry.target) === key);
          focus(first?.id ?? "", src);
        }}
        onToggle={onToggleSource}
        onRemove={(src) => {
          const key = sourceKey(src);
          studio.removeGroup(items.filter((entry) => sourceKey(entry.target) === key));
          if (key === activeKey) target(screen);
        }}
      />
      <WidgetTree
        key={activeKey}
        studio={studio}
        session={session}
        inspect={inspect}
        target={activeSource}
        items={sourceItems}
      />
    </>
  );
}

export function SourcePanel({
  output,
  studio,
  inspect,
  standalone,
}: SourcePanelProps & { standalone?: StandaloneOutput }) {
  const { session } = output;
  const { scene, go, item } = studio;
  const { tab, selectTab } = useSidebarTab(session);
  const obsReady = session.connected && session.screen === "obs";

  function toggleSceneHidden(targetScene: number, hidden: boolean) {
    if (studio.layout) return;
    studio.update({
      scene,
      id: item?.id ?? "",
      layout: studio.layout,
      project: setSceneHidden(studio.project, targetScene, hidden),
    });
  }

  function toggleSourceHidden(src: Source, hidden: boolean) {
    studio.update({
      scene,
      id: item?.id ?? "",
      layout: studio.layout,
      project: setSourceHidden(studio.project, scene, src, hidden),
    });
  }

  return (
    <aside className={s.left}>
      <SidebarTabs tab={tab} session={session} onSelect={selectTab} />

      <div className={s.sidebarPane}>
        <div className={s.sidebarBody}>
          {tab === "obs" && obsReady && (
            <Navigation
              output={output}
              studio={studio}
              scene={scene}
              go={go}
              onExport={() => studio.open("export")}
              onToggleScene={toggleSceneHidden}
            />
          )}

          {tab === "widgets" && studio.layout && (
            <>
              <div
                className={s.sidebarHead}
                style={
                  {
                    "--nav-height": session.sidebar.height
                      ? `${session.sidebar.height}px`
                      : undefined,
                  } as CSSProperties
                }
              >
                <WidgetPicker session={session} studio={studio} />
              </div>
              <Divider sidebar={session.sidebar} />
            </>
          )}

          <div className={s.sourceList} data-view-scroll="sources" key={scene}>
            <SidebarContent
              tab={tab}
              obsReady={obsReady}
              output={output}
              studio={studio}
              inspect={inspect}
              onToggleSource={toggleSourceHidden}
            />
          </div>

          {tab === "widgets" && studio.layout && standalone && (
            <WidgetExportBar
              name={session.widgets.name}
              layout={studio.layout}
              output={standalone}
              project={studio.project}
              configure={studio.configure}
            />
          )}
        </div>
      </div>
    </aside>
  );
}
