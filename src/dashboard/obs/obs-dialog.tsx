import { useState } from "react";
import formStyles from "../ui/form.module.css";
import { IconButton } from "../ui/icon-button.js";
import { ICON_SIZE, IconRotateCw } from "../ui/icons.js";
import { Modal } from "../ui/modal.js";
import { Notice } from "../ui/notice.js";
import { ObsConnectForm } from "./obs-connect-form.js";
import { ObsScenes } from "./obs-scenes.js";
import type { useObsWidget } from "./use-obs-widget.js";

type Obs = ReturnType<typeof useObsWidget>;

export type ObsDialogMode = "connection" | "widget";

interface DialogProps {
  obs: Obs;
  onClose: () => void;
}

function ConnectionDialog({ obs, onClose }: DialogProps) {
  return (
    <Modal title="OBS connection" onClose={onClose} dismissOnBackdrop>
      <div className={formStyles.form}>
        <ObsConnectForm obs={obs} manageCredentials onDone={onClose} />
        {obs.error && <Notice tone="error">{obs.error}</Notice>}
      </div>
    </Modal>
  );
}

function ScenesDialog({ obs, onClose }: DialogProps) {
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string }>();
  const [busy, setBusy] = useState(false);

  async function sync() {
    setBusy(true);
    setFeedback(undefined);

    try {
      await obs.resend();
      setFeedback({ tone: "success", message: "Widget settings sent to OBS." });
    } catch (cause) {
      setFeedback({
        tone: "error",
        message: cause instanceof Error ? cause.message : "Unable to send widget settings.",
      });
    } finally {
      setBusy(false);
    }
  }

  const titleAction = obs.sourceLinked && (
    <IconButton
      quiet
      title={busy ? "Syncing to OBS…" : "Sync to OBS"}
      aria-busy={busy}
      disabled={busy}
      onClick={() => void sync()}
    >
      <IconRotateCw size={ICON_SIZE.sm} />
    </IconButton>
  );

  return (
    <Modal title="OBS scenes" titleAction={titleAction} onClose={onClose} dismissOnBackdrop>
      <div className={formStyles.form}>
        {feedback && <Notice tone={feedback.tone}>{feedback.message}</Notice>}
        <ObsScenes obs={obs} />
        {obs.dialogError && <Notice tone="error">{obs.dialogError}</Notice>}
      </div>
    </Modal>
  );
}

function WidgetDialog({ obs, onClose }: DialogProps) {
  if (obs.status === "connected") return <ScenesDialog obs={obs} onClose={onClose} />;

  return (
    <Modal title="Connect OBS" onClose={onClose} dismissOnBackdrop>
      <div className={formStyles.form}>
        <ObsConnectForm obs={obs} />
        {obs.dialogError && <Notice tone="error">{obs.dialogError}</Notice>}
      </div>
    </Modal>
  );
}

export function ObsDialog({ mode, ...props }: DialogProps & { mode: ObsDialogMode }) {
  return mode === "connection" ? <ConnectionDialog {...props} /> : <WidgetDialog {...props} />;
}
