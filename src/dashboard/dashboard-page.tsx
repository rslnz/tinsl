import { SceneContext } from "./studio/scene-context.js";
import "./tokens.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Editor } from "./studio/app.js";
import start from "./studio/canvas/first-run.module.css";
import { PreviewContext } from "./studio/canvas/sources.js";
import s from "./studio/journey.module.css";
import { Connect } from "./studio/obs/connect.js";
import { prepareStorage } from "./studio/persistence/storage.js";
import { type Session, useSession } from "./studio/session.js";
import { Button } from "./ui/button.js";
import { outsideDialog } from "./ui/modal.js";

function ConnectionDialog({ session }: { session: Session }) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropDown = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      className={s.connectionDialog}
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

function ProjectStorage({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    if (status !== "loading") return;

    void prepareStorage().then(
      () => setStatus("ready"),
      () => setStatus("failed"),
    );
  }, [status]);

  if (status === "ready") return children;

  return (
    <main className={start.start}>
      <div className={start.center}>
        {status === "loading" ? (
          "Opening projects…"
        ) : (
          <>
            <p role="alert">Couldn’t open saved projects.</p>
            <Button onClick={() => setStatus("loading")}>Try again</Button>
          </>
        )}
      </div>
    </main>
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

function Dashboard() {
  const session = useSession();
  const { scenes, program, scope, writable, published, complete } = session;
  const sceneContext = useMemo(
    () => ({ scenes, program, scope, writable, published, complete }),
    [scenes, program, scope, writable, published, complete],
  );

  return (
    <SceneContext.Provider value={sceneContext}>
      <PreviewContext.Provider value={session.feed}>
        <Workspace session={session} />
        {session.dialog && <ConnectionDialog session={session} />}
      </PreviewContext.Provider>
    </SceneContext.Provider>
  );
}

export function DashboardPage() {
  return (
    <ProjectStorage>
      <Dashboard />
    </ProjectStorage>
  );
}
