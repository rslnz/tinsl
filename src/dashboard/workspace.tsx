import "./tokens.css";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import start from "./studio/canvas/first-run.module.css";
import { prepareStorage } from "./studio/persistence/storage.js";
import { SceneContext } from "./studio/scene-context.js";
import type { Session } from "./studio/session.js";
import { Button } from "./ui/button.js";
import { Modal } from "./ui/modal.js";

export function ProjectStorage({ children }: { children: React.ReactNode }) {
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

export function Scenes({ session, children }: { session: Session; children: ReactNode }) {
  const { scenes, program, scope, writable, published, complete } = session;
  const sceneContext = useMemo(
    () => ({ scenes, program, scope, writable, published, complete }),
    [scenes, program, scope, writable, published, complete],
  );

  return (
    <SceneContext.Provider value={sceneContext}>
      {children}
      {session.importFailure && (
        <Modal title="Import saved locally" close={() => session.reportImportFailure("")}>
          <p role="alert">{session.importFailure}</p>
          <p>Review pending changes before applying. Apply includes your drafts.</p>
        </Modal>
      )}
    </SceneContext.Provider>
  );
}
