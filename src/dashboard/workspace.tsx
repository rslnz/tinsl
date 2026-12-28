import "./tokens.css";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import start from "./studio/canvas/first-run.module.css";
import { PreviewContext } from "./studio/canvas/sources.js";
import { prepareStorage } from "./studio/persistence/storage.js";
import { SceneContext } from "./studio/scene-context.js";
import type { Session } from "./studio/session.js";
import { Button } from "./ui/button.js";
import { SheetContext } from "./ui/use-sheet.js";

export function ProjectStorage({ sheet, children }: { sheet: boolean; children: React.ReactNode }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    if (status !== "loading") return;

    void prepareStorage().then(
      () => setStatus("ready"),
      () => setStatus("failed"),
    );
  }, [status]);

  if (status === "ready") {
    return <SheetContext.Provider value={sheet}>{children}</SheetContext.Provider>;
  }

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
  const { scenes, program, scope, writable, published, complete, video } = session;
  const sceneContext = useMemo(
    () => ({ scenes, program, scope, writable, published, complete, video }),
    [scenes, program, scope, writable, published, complete, video],
  );

  return (
    <SceneContext.Provider value={sceneContext}>
      <PreviewContext.Provider value={session.feed}>{children}</PreviewContext.Provider>
    </SceneContext.Provider>
  );
}
