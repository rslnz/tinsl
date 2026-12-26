import { Editor } from "./studio/app.js";
import start from "./studio/canvas/first-run.module.css";
import { EmptyStudio } from "./studio/empty-studio.js";
import s from "./studio/journey.module.css";
import { Connect } from "./studio/obs/connect.js";
import { type Session, useSession } from "./studio/session.js";
import { Button } from "./ui/button.js";
import { Dialog } from "./ui/modal.js";
import { useNarrowLayout } from "./ui/use-sheet.js";
import { ProjectStorage, Scenes } from "./workspace.js";

function Workspace({ session }: { session: Session }) {
  const { widgets, history, screen, version, resuming, cancelResume } = session;
  if (resuming) {
    return (
      <main className={start.start}>
        <div className={start.center}>
          <p>Connecting to OBS…</p>
          <Button quiet onClick={cancelResume}>
            Open widgets
          </Button>
        </div>
      </main>
    );
  }

  if (!history) return screen === "manual" ? <EmptyStudio session={session} /> : null;

  return (
    <Editor
      key={screen + (screen === "obs" ? version : widgets.current?.id)}
      workspace={screen}
      session={session}
      history={history}
    />
  );
}

function Dashboard() {
  const session = useSession();

  return (
    <Scenes session={session}>
      <Workspace session={session} />
      {session.dialog && (
        <Dialog title="Connect OBS" close={session.stop} className={s.connectionDialog}>
          <Connect session={session} />
        </Dialog>
      )}
    </Scenes>
  );
}

export function DashboardPage() {
  const narrow = useNarrowLayout();
  return (
    <ProjectStorage sheet={narrow}>
      <Dashboard />
    </ProjectStorage>
  );
}
