import { useLayoutEffect, useRef } from "react";
import { Editor } from "./studio/app.js";
import { PreviewContext } from "./studio/canvas/sources.js";
import s from "./studio/journey.module.css";
import { Connect } from "./studio/obs/connect.js";
import { type Session, useSession } from "./studio/session.js";
import { outsideDialog } from "./ui/modal.js";
import modal from "./ui/modal.module.css";
import { SheetContext, useNarrowLayout, useSheet } from "./ui/use-sheet.js";
import { ProjectStorage, Scenes } from "./workspace.js";

function ConnectionDialog({ session }: { session: Session }) {
  const sheet = useSheet();
  const ref = useRef<HTMLDialogElement>(null);
  const backdropDown = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      className={sheet ? modal.dialog : s.connectionDialog}
      data-sheet={sheet || undefined}
      aria-label="Connect OBS"
      ref={ref}
      onPointerDown={(e) => {
        backdropDown.current =
          e.button === 0 && e.target === e.currentTarget && outsideDialog(e.currentTarget, e);
      }}
      onPointerUp={(e) => {
        const outside =
          backdropDown.current &&
          e.button === 0 &&
          e.target === e.currentTarget &&
          outsideDialog(e.currentTarget, e);
        backdropDown.current = false;
        if (outside) session.stop();
      }}
      onCancel={(e) => {
        e.preventDefault();
        session.stop();
      }}
    >
      <Connect session={session} />
    </dialog>
  );
}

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
        {session.dialog && <ConnectionDialog session={session} />}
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
