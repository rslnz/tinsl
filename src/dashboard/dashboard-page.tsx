import { useLayoutEffect } from "react";
import { Editor } from "./studio/app.js";
import { PreviewContext } from "./studio/canvas/sources.js";
import s from "./studio/journey.module.css";
import { Connect } from "./studio/obs/connect.js";
import { type Session, useSession } from "./studio/session.js";
import { Dialog } from "./ui/modal.js";
import { SheetContext, useNarrowLayout } from "./ui/use-sheet.js";
import { ProjectStorage, Scenes } from "./workspace.js";

function Workspace({ session }: { session: Session }) {
  const { widgets, history, screen, version } = session;
  if (!history) return null;

  return (
    <Editor
      key={screen + (screen === "obs" ? version : widgets.current?.id)}
      workspace={screen}
      session={session}
      history={history}
    />
  );
}

function useWidgetFallback(session: Session) {
  const { screen, reconnecting, retry, requested, widgets, transfer, dismissTransfer, activate } =
    session;

  useLayoutEffect(() => {
    if (reconnecting) {
      // Only a failed resume or a lost connection cancels navigation to OBS.
      // Loading a scene collection can also make the catalog temporarily unavailable.
      if (screen === "obs" || (retry && requested.current)) activate("manual");
      if (transfer) dismissTransfer();
    }

    if (screen === "manual" && !widgets.current) widgets.add();
  }, [screen, reconnecting, retry, requested, widgets, transfer, dismissTransfer, activate]);
}

function Dashboard() {
  const session = useSession();
  useWidgetFallback(session);

  return (
    <Scenes session={session}>
      <PreviewContext.Provider value={session.feed}>
        <Workspace session={session} />
        {session.dialog && (
          <Dialog title="Connect OBS" close={session.stop} className={s.connectionDialog}>
            <Connect session={session} />
          </Dialog>
        )}
      </PreviewContext.Provider>
    </Scenes>
  );
}

export function DashboardPage() {
  const narrow = useNarrowLayout();
  return (
    <ProjectStorage>
      <SheetContext.Provider value={narrow}>
        <Dashboard />
      </SheetContext.Provider>
    </ProjectStorage>
  );
}
