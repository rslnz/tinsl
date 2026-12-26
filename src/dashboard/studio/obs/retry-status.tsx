import { useEffect, useState } from "react";
import { Button } from "../../ui/button.js";
import type { Session } from "../session.js";
import s from "./publish.module.css";

function useCountdown(at?: number) {
  const [time, setTime] = useState(Date.now);

  useEffect(() => {
    if (!at) return;
    setTime(Date.now());
    const timer = window.setInterval(() => setTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [at]);

  return at ? Math.max(1, Math.ceil((at - time) / 1000)) : 0;
}

export function RetryStatus({
  session,
}: {
  session: Pick<Session, "retry" | "reconnecting" | "dock" | "stop">;
}) {
  const { retry, reconnecting, dock, stop } = session;
  const seconds = useCountdown(retry?.at);
  const label = reconnecting ? "OBS unavailable" : "Connecting to OBS…";

  return (
    <div className={dock ? s.offline : s.reconnecting}>
      <strong role="status">{label}</strong>
      {dock && reconnecting && (
        <span>{retry ? `Retrying automatically in ${seconds}s` : "Reconnecting…"}</span>
      )}
      <div className={s.retryActions}>
        {reconnecting && (
          <Button disabled={!retry} onClick={retry?.now} title="Retry now">
            {dock ? "Retry now" : retry ? `Retry in ${seconds}s` : "Retrying…"}
          </Button>
        )}
        <Button quiet onClick={stop}>
          {dock && reconnecting ? "Settings" : "Cancel"}
        </Button>
      </div>
    </div>
  );
}
