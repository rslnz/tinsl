import type { ReactNode } from "react";
import { IconButton } from "./icon-button.js";
import { IconClose, IconWarning } from "./icons.js";
import s from "./warning.module.css";

export function Warning({ children, dismiss }: { children: ReactNode; dismiss?: () => void }) {
  return (
    <div className={s.warning} role="alert">
      <IconWarning size={16} />
      <span>{children}</span>
      {dismiss && (
        <IconButton quiet title="Dismiss warning" onClick={dismiss}>
          <IconClose size={14} />
        </IconButton>
      )}
    </div>
  );
}
