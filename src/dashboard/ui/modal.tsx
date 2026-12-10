import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef } from "react";
import { IconButton } from "./icon-button.js";
import { ICON_SIZE, IconClose } from "./icons.js";
import styles from "./modal.module.css";

export interface ModalProps {
  title: string;
  titleAction?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  dismissOnBackdrop?: boolean;
}

function keepTabInDialog(event: KeyboardEvent<HTMLDivElement>): void {
  const dialog = event.currentTarget;
  const controls = [
    ...dialog.querySelectorAll<HTMLElement>(
      "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]",
    ),
  ].filter((control) => control.tabIndex >= 0 && control.getClientRects().length > 0);
  const first = controls[0];
  const last = controls.at(-1);
  const active = document.activeElement;

  if (!first || (event.shiftKey ? active === first || active === dialog : active === last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

export function Modal({
  title,
  titleAction,
  onClose,
  children,
  dismissOnBackdrop = false,
}: ModalProps) {
  const dialog = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const previous = document.activeElement;
    dialog.current?.focus({ preventScroll: true });

    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (document.activeElement === document.body) dialog.current?.focus({ preventScroll: true });
  });

  return (
    <div className={styles.backdrop}>
      {dismissOnBackdrop && (
        <button
          type="button"
          className={styles.backdropButton}
          aria-label="Dismiss dialog"
          tabIndex={-1}
          onClick={onClose}
        />
      )}
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={styles.dialog}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          } else if (event.key === "Tab") {
            keepTabInDialog(event);
          }
        }}
      >
        <div className={styles.header}>
          <div className={styles.heading}>
            <h2 className={styles.title}>{title}</h2>
            {titleAction}
          </div>
          <IconButton quiet title="Close (Esc)" onClick={onClose}>
            <IconClose size={ICON_SIZE.sm} />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}
