import { useCallback, useEffect, useState } from "react";
import { IconClose } from "../../ui/icons.js";
import type { Workspace } from "../session.js";
import s from "./first-run.module.css";

const TIPS_SEEN_KEY = "tinsl-studio-tipsSeen";

function stepsFor(workspace: Workspace, connected: boolean) {
  const manual = workspace === "manual";

  return [
    manual
      ? [
          "Left panel · Widgets & OBS",
          "Add decorations here, manage widgets, or click Connect OBS for live scenes.",
        ]
      : [
          "Left panel · Scenes & sources",
          "Pick an OBS scene and source, then add decorations to it here.",
        ],
    [
      "Right panel · Style & shape",
      "Select a decoration to tune its look, or press C to edit its contour and segments.",
    ],
    connected
      ? [
          "Auto-apply & export",
          "Edits sync to OBS automatically. You can toggle this in the OBS menu or export HTML.",
        ]
      : [
          "Left panel · Export",
          "Copy a direct Browser Source URL or download an offline HTML file from the sidebar.",
        ],
  ] as const;
}

interface HintProps {
  dismiss: () => void;
  workspace: Workspace;
  connected: boolean;
}

export function Hints({ dismiss, workspace, connected }: HintProps) {
  const [step, setStep] = useState(0);
  const steps = stepsFor(workspace, connected);
  const [title, text] = steps[step] ?? steps[0];
  const last = step >= steps.length - 1;

  useEffect(() => {
    const hide = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]"))
        dismiss();
    };

    window.addEventListener("keydown", hide);

    return () => window.removeEventListener("keydown", hide);
  }, [dismiss]);

  return (
    <aside className={s.tip} data-step={step} data-obs={connected} aria-label="Quick tour">
      <div className={s.tipTitle}>
        <strong>{title}</strong>
        <button type="button" aria-label="Dismiss tips" onClick={dismiss}>
          <IconClose size={14} />
        </button>
      </div>

      <p>{text}</p>

      <div className={s.tipFooter}>
        <span className={s.tipCount}>
          {step + 1} / {steps.length}
        </span>
        <div className={s.tipActions}>
          {step > 0 && (
            <button type="button" className={s.tipBack} onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button type="button" onClick={() => (last ? dismiss() : setStep(step + 1))}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </aside>
  );
}

export function useHints() {
  const [show, set] = useState(() => {
    try {
      return localStorage.getItem(TIPS_SEEN_KEY) !== "true";
    } catch {
      return false;
    }
  });

  const dismiss = useCallback(() => {
    set(false);
    try {
      localStorage.setItem(TIPS_SEEN_KEY, "true");
    } catch {
      // Tips can still be dismissed for this session.
    }
  }, []);

  return { show, replay: () => set(true), dismiss };
}
