import { DockSetupPanel } from "../dock/setup.js";
import { Button } from "../ui/button.js";
import { IconLayers, IconPlus } from "../ui/icons.js";
import { Notices } from "./editor-controls.js";
import { EmptyInspector } from "./inspector/inspector.js";
import type { Session } from "./session.js";
import { ObsConnectPanel, SidebarTabs, useSidebarTab } from "./sidebar/navigation.js";
import st from "./sidebar/source-tree.module.css";
import { WidgetPicker } from "./sidebar/widget-picker.js";
import s from "./studio.module.css";
import { StudioHeader } from "./toolbar.js";

export function EmptyStudio({ session }: { session: Session }) {
  const { tab, selectTab } = useSidebarTab(session);
  const unavailable = session.widgets.incompatible.length > 0;

  return (
    <main className={s.shell} data-layers="true" data-preview="true">
      <StudioHeader />

      <aside className={s.left}>
        <SidebarTabs tab={tab} session={session} onSelect={selectTab} />

        <div className={s.sidebarPane}>
          <div className={s.sidebarBody}>
            <div className={s.sourceList} data-view-scroll="sources">
              {tab === "dock" ? (
                <DockSetupPanel />
              ) : tab === "obs" ? (
                <ObsConnectPanel session={session} />
              ) : (
                <div className={st.sourceSection}>
                  <WidgetPicker session={session} />
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>

      <section className={`${s.middle} ${s.emptyCanvas}`}>
        <IconLayers size={24} />
        <span>{unavailable ? "No editable widgets" : "No widgets yet"}</span>
        <Button variant="primary" onClick={() => session.widgets.add()}>
          <IconPlus size={15} />
          New widget
        </Button>
      </section>

      <EmptyInspector message="Create a widget to start editing" />

      <Notices alerts={session.alerts}>{null}</Notices>
    </main>
  );
}
