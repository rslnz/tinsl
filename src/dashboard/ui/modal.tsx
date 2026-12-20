import { type ReactNode, useLayoutEffect, useRef } from "react";
import { NavigationContext } from "../state/navigation.js";
import { Button } from "./button.js";
import { Help } from "./help.js";
import { IconClose } from "./icons.js";
import s from "./modal.module.css";
import { useSheet } from "./use-sheet.js";

function outsideDialog(dialog: HTMLDialogElement, event: { clientX: number; clientY: number }) {
  const { left, right, top, bottom } = dialog.getBoundingClientRect();

  return (
    event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
  );
}

interface DialogProps {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}

export function Dialog({
  title,
  children,
  close,
  busy = false,
  className = s.dialog,
}: DialogProps & { className?: string }) {
  const sheet = useSheet();
  const ref = useRef<HTMLDialogElement>(null);
  const backdropDown = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();

    return () => dialog?.close();
  }, []);

  return (
    <dialog
      className={sheet ? s.dialog : className}
      data-sheet={sheet || undefined}
      aria-label={title}
      ref={ref}
      aria-busy={busy}
      onPointerDown={(e) => {
        backdropDown.current =
          e.button === 0 &&
          e.target === e.currentTarget &&
          (sheet || !e.currentTarget.querySelector("[data-popover-menu]")) &&
          outsideDialog(e.currentTarget, e);
      }}
      onPointerUp={(e) => {
        const outside =
          backdropDown.current &&
          e.button === 0 &&
          e.target === e.currentTarget &&
          outsideDialog(e.currentTarget, e);
        backdropDown.current = false;
        if (outside && !busy) close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();

        if (!busy) close();
      }}
    >
      <NavigationContext.Provider value={null}>{children}</NavigationContext.Provider>
    </dialog>
  );
}

export function Modal({
  title,
  children,
  close,
  busy = false,
  failure,
  actions,
}: DialogProps & { failure?: string; actions?: ReactNode }) {
  return (
    <Dialog title={title} close={close} busy={busy}>
      <header className={s.title}>
        <h2>{title}</h2>
        {failure && (
          <span role="alert" className={s.failure}>
            Failed<Help label="Error details">{failure}</Help>
          </span>
        )}

        {actions}
        <Button quiet iconOnly disabled={busy} aria-label="Close" onClick={close}>
          <IconClose size={16} />
        </Button>
      </header>

      <div className={s.content} inert={busy}>
        {children}
      </div>
    </Dialog>
  );
}

export function Actions({ cancel, children }: { cancel?: () => void; children: ReactNode }) {
  return (
    <div className={s.actions}>
      {cancel && (
        <Button quiet onClick={cancel}>
          Cancel
        </Button>
      )}
      {children}
    </div>
  );
}
