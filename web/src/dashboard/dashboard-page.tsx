import type { HealthResponse, WidgetParams } from "@tinsl/shared";
import { useEffect, useState } from "react";
import { WORKER_URL } from "../config";
import { WidgetCanvas } from "../renderer/widget-canvas";
import styles from "./dashboard-page.module.css";
import "./tokens.css";

type WorkerStatus = "checking" | "online" | "offline";

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return "ok" in value && value.ok === true;
}

function useWorkerStatus(): WorkerStatus {
  const [status, setStatus] = useState<WorkerStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${WORKER_URL}/health`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {
        setStatus(isHealthResponse(data) ? "online" : "offline");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus("offline");
        }
      });

    return () => controller.abort();
  }, []);

  return status;
}

export function DashboardPage() {
  const workerStatus = useWorkerStatus();
  const [params, setParams] = useState<WidgetParams>({
    label: "tinsl preview",
    accentColor: "#60a5fa",
  });

  return (
    <div className={styles.page}>
      <div className={styles.layout}>
        <header className={styles.header}>
          <h1 className={styles.title}>tinsl</h1>
          <div className={styles.status}>
            <span
              className={`${styles.dot} ${workerStatus === "online" ? styles.dotOnline : ""}`}
            />
            <span>worker: {workerStatus}</span>
          </div>
        </header>

        <main className={styles.workspace}>
          <section className={styles.panel}>
            <label className={styles.field}>
              <span>Label</span>
              <input
                className={styles.input}
                type="text"
                value={params.label}
                onChange={(event) => setParams((prev) => ({ ...prev, label: event.target.value }))}
              />
            </label>

            <label className={styles.field}>
              <span>Accent</span>
              <input
                className={styles.colorInput}
                type="color"
                value={params.accentColor}
                onChange={(event) =>
                  setParams((prev) => ({ ...prev, accentColor: event.target.value }))
                }
              />
            </label>
          </section>

          <section className={styles.preview}>
            <WidgetCanvas params={params} />
          </section>
        </main>
      </div>
    </div>
  );
}
